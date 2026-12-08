import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/api/send_state.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/demands/application/demands_controller.dart';
import 'package:agrisync/features/offers/application/offers_controller.dart';
import 'package:agrisync/features/orders/application/orders_controller.dart';
import 'package:agrisync/features/produce_plans/application/produce_plans_controller.dart';
import 'package:agrisync/features/requests/application/request_entry.dart';
import 'package:agrisync/features/requests/data/requests_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';

final receivedSupplyRequestsProvider =
    AsyncNotifierProvider<ReceivedSupplyRequests, List<SupplyRequest>>(
      ReceivedSupplyRequests.new,
    );

class ReceivedSupplyRequests extends AsyncNotifier<List<SupplyRequest>> {
  @override
  Future<List<SupplyRequest>> build() {
    // Loaded again for the next person who signs in.
    ref.watch(sessionProvider.select((session) => session.value?.id));
    return ref.watch(requestsRepositoryProvider).receivedSupplyRequests();
  }
}

final receivedOfferRequestsProvider =
    AsyncNotifierProvider<ReceivedOfferRequests, List<OfferRequest>>(
      ReceivedOfferRequests.new,
    );

class ReceivedOfferRequests extends AsyncNotifier<List<OfferRequest>> {
  @override
  Future<List<OfferRequest>> build() {
    ref.watch(sessionProvider.select((session) => session.value?.id));
    return ref.watch(requestsRepositoryProvider).receivedOfferRequests();
  }
}

/// Both kinds in one list: those waiting for you first, then newest first.
/// Fails if either can't be loaded, so that nobody is left waiting unseen.
final receivedRequestsProvider = FutureProvider.autoDispose<List<RequestEntry>>(
  (ref) async {
    final supply = ref.watch(receivedSupplyRequestsProvider.future);
    final offer = ref.watch(receivedOfferRequestsProvider.future);
    final lists = await Future.wait<List<RequestEntry>>([
      supply.then((requests) => [for (final r in requests) SupplyEntry(r)]),
      offer.then((requests) => [for (final r in requests) OfferEntry(r)]),
    ]);
    int waiting(RequestEntry request) => request.isPending ? 0 : 1;
    return lists.expand((list) => list).toList()..sort((a, b) {
      final first = waiting(a).compareTo(waiting(b));
      return first != 0 ? first : b.createdAt.compareTo(a.createdAt);
    });
  },
);

/// Fetches both kinds again.
void invalidateReceived(void Function(ProviderOrFamily) invalidate) {
  invalidate(receivedSupplyRequestsProvider);
  invalidate(receivedOfferRequestsProvider);
}

/// How answering a request ended.
sealed class DecideOutcome {
  const DecideOutcome();
}

final class Decided extends DecideOutcome {
  const Decided();
}

/// The server asks first: it's more than is still needed. Accept again with
/// `force` if the person agrees.
final class DecideNeedsConfirmation extends DecideOutcome {
  const DecideNeedsConfirmation(this.question);

  final AppFailure question;
}

/// The reason is in the controller's state.
final class NotDecided extends DecideOutcome {
  const NotDecided();
}

final decideControllerProvider =
    NotifierProvider.autoDispose<DecideController, SendState>(
      DecideController.new,
    );

/// Accepting or rejecting a request you received.
class DecideController extends Notifier<SendState> {
  @override
  SendState build() => const SendState();

  Future<DecideOutcome> accept(RequestEntry request, {bool force = false}) =>
      _send(
        request,
        (repository) => switch (request) {
          SupplyEntry() => repository.acceptSupplyRequest(
            request.id,
            force: force,
          ),
          OfferEntry() => repository.acceptOfferRequest(request.id),
        },
        // Only a request to supply can be accepted over what is needed.
        mayAsk: request is SupplyEntry && !force,
      );

  Future<DecideOutcome> reject(RequestEntry request, String? reason) => _send(
    request,
    (repository) => switch (request) {
      SupplyEntry() => repository.rejectSupplyRequest(request.id, reason),
      OfferEntry() => repository.rejectOfferRequest(request.id, reason),
    },
  );

  Future<DecideOutcome> _send(
    RequestEntry request,
    Future<void> Function(RequestsRepository repository) send, {
    bool mayAsk = false,
  }) async {
    if (state.busy) return const NotDecided();
    state = const SendState(busy: true);
    // Kept in hand, so the lists are refreshed even if the screen is closed.
    final container = ref.container;
    AppFailure? failure;
    try {
      await send(ref.read(requestsRepositoryProvider));
    } on AppFailure catch (error) {
      failure = error;
    }

    // After a failure too: someone may have got there first. Stays busy until
    // the new status is in, so it can't be answered twice. Accepting also
    // takes from an offer and the crop behind it.
    invalidateReceived(container.invalidate);
    container
      ..invalidate(myOffersProvider)
      ..invalidate(producePlansProvider)
      ..invalidate(demandsProvider)
      ..invalidate(demandSuppliesProvider)
      ..invalidate(myPostsProvider)
      // Accepting a request on your offer makes an order.
      ..invalidate(ordersProvider);
    List<RequestEntry>? requests;
    try {
      requests = await container.read(receivedRequestsProvider.future);
    } on Object {
      // The screen shows why the requests couldn't be loaded.
    }

    if (failure == null) {
      if (ref.mounted) state = const SendState();
      return const Decided();
    }
    // A 409 asks only while the request is still waiting.
    final question =
        mayAsk &&
        failure.kind == FailureKind.conflict &&
        (requests?.any((r) => r.id == request.id && r.isPending) ?? false);
    if (ref.mounted) {
      state = question ? const SendState() : SendState(failure: failure);
    }
    return question ? DecideNeedsConfirmation(failure) : const NotDecided();
  }
}
