import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/api/send_state.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/produce_plans/data/produce_plans_repository.dart';
import 'package:agrisync/features/stock/application/incoming_controller.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Your crops. Those still in the field come first, the next harvest at the
/// top. The rest stay as the server sends them.
final producePlansProvider =
    AsyncNotifierProvider<ProducePlans, List<ProducePlan>>(ProducePlans.new);

class ProducePlans extends AsyncNotifier<List<ProducePlan>> {
  @override
  Future<List<ProducePlan>> build() async {
    // Loaded again for the next person who signs in.
    ref.watch(sessionProvider.select((session) => session.value?.id));
    return _inFieldFirst(
      await ref.watch(producePlansRepositoryProvider).list(),
    );
  }

  static List<ProducePlan> _inFieldFirst(List<ProducePlan> plans) {
    bool over(ProducePlan plan) =>
        plan.status == ProducePlanStatus.harvested ||
        plan.status == ProducePlanStatus.failed;
    return [
      ...plans.where((plan) => !over(plan)).toList()
        ..sort((a, b) => a.harvestFrom.compareTo(b.harvestFrom)),
      ...plans.where(over),
    ];
  }
}

final addCropControllerProvider =
    NotifierProvider.autoDispose<AddCropController, SendState>(
      AddCropController.new,
    );

class AddCropController extends Notifier<SendState> {
  @override
  SendState build() => const SendState();

  /// True if the crop was added.
  Future<bool> add(CreateProducePlanRequest request) async {
    if (state.busy) return false;
    state = const SendState(busy: true);
    // Kept in hand, so the list is refreshed even if the screen is closed.
    final container = ref.container;
    try {
      await ref.read(producePlansRepositoryProvider).create(request);
      if (ref.mounted) state = const SendState();
      return true;
    } on AppFailure catch (failure) {
      if (ref.mounted) state = SendState(failure: failure);
      return false;
    } finally {
      // After a failure too: a timed out send may have arrived.
      container.invalidate(producePlansProvider);
    }
  }
}

/// How a status update ended.
sealed class StatusOutcome {
  const StatusOutcome();
}

final class StatusSaved extends StatusOutcome {
  const StatusSaved(this.plan);

  final ProducePlan plan;
}

/// The server asks first: the harvest is less than was already sold. Send
/// again with `confirmShortfall` if the person agrees.
final class StatusNeedsConfirmation extends StatusOutcome {
  const StatusNeedsConfirmation(this.question);

  final AppFailure question;
}

/// The reason is in the controller's state.
final class StatusNotSaved extends StatusOutcome {
  const StatusNotSaved();
}

final cropStatusControllerProvider =
    NotifierProvider.autoDispose<CropStatusController, SendState>(
      CropStatusController.new,
    );

class CropStatusController extends Notifier<SendState> {
  @override
  SendState build() => const SendState();

  Future<StatusOutcome> save(
    String id,
    UpdateProducePlanStatusRequest request,
  ) async {
    if (state.busy) return const StatusNotSaved();
    state = const SendState(busy: true);
    final container = ref.container;
    ProducePlan? saved;
    AppFailure? failure;
    try {
      saved = await ref
          .read(producePlansRepositoryProvider)
          .setStatus(id, request);
    } on AppFailure catch (error) {
      failure = error;
    }

    // Stays busy until the crop is up to date again. A harvest also leaves
    // what is on its way.
    container
      ..invalidate(producePlansProvider)
      ..invalidate(incomingProvider);
    List<ProducePlan>? plans;
    try {
      plans = await container.read(producePlansProvider.future);
    } on Object {
      // The screen shows why the crops couldn't be loaded.
    }

    if (saved != null) {
      if (ref.mounted) state = const SendState();
      return StatusSaved(saved);
    }
    // A 409 asks about a short harvest, unless the crop turns out to have
    // been harvested already.
    final question =
        failure!.kind == FailureKind.conflict &&
        request.status == ProducePlanStatus.harvested &&
        request.confirmShortfall != true &&
        (plans?.any(
              (plan) =>
                  plan.id == id && plan.status != ProducePlanStatus.harvested,
            ) ??
            false);
    if (ref.mounted) {
      state = question ? const SendState() : SendState(failure: failure);
    }
    return question ? StatusNeedsConfirmation(failure) : const StatusNotSaved();
  }
}
