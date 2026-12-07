import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/api/send_state.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/requests/application/request_entry.dart';
import 'package:agrisync/features/requests/data/requests_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// The supply requests you've sent. The market marks its needs with these.
final mySupplyRequestsProvider =
    AsyncNotifierProvider<MySupplyRequests, List<SupplyRequest>>(
      MySupplyRequests.new,
    );

class MySupplyRequests extends AsyncNotifier<List<SupplyRequest>> {
  @override
  Future<List<SupplyRequest>> build() {
    // Loaded again for the next person who signs in.
    ref.watch(sessionProvider.select((session) => session.value?.id));
    return ref.watch(requestsRepositoryProvider).supplyRequests();
  }
}

final myOfferRequestsProvider =
    AsyncNotifierProvider<MyOfferRequests, List<OfferRequest>>(
      MyOfferRequests.new,
    );

class MyOfferRequests extends AsyncNotifier<List<OfferRequest>> {
  @override
  Future<List<OfferRequest>> build() {
    ref.watch(sessionProvider.select((session) => session.value?.id));
    return ref.watch(requestsRepositoryProvider).offerRequests();
  }
}

/// Both kinds in one list, newest first. Fails if either can't be loaded, so
/// that a missing request is never taken for one that was never sent.
final myRequestsProvider = FutureProvider.autoDispose<List<RequestEntry>>((
  ref,
) async {
  final supply = ref.watch(mySupplyRequestsProvider.future);
  final offer = ref.watch(myOfferRequestsProvider.future);
  final lists = await Future.wait<List<RequestEntry>>([
    supply.then((requests) => [for (final r in requests) SupplyEntry(r)]),
    offer.then((requests) => [for (final r in requests) OfferEntry(r)]),
  ]);
  return lists.expand((list) => list).toList()
    ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
});

final withdrawControllerProvider =
    NotifierProvider.autoDispose<WithdrawController, SendState>(
      WithdrawController.new,
    );

class WithdrawController extends Notifier<SendState> {
  @override
  SendState build() => const SendState();

  /// True if it was withdrawn.
  Future<bool> withdraw(RequestEntry request) async {
    if (state.busy) return false;
    state = const SendState(busy: true);
    // Kept in hand, so the list is refreshed even if the screen is closed.
    final container = ref.container;
    final repository = ref.read(requestsRepositoryProvider);
    AppFailure? failure;
    try {
      await switch (request) {
        SupplyEntry() => repository.withdrawSupplyRequest(request.id),
        OfferEntry() => repository.withdrawOfferRequest(request.id),
      };
    } on AppFailure catch (error) {
      failure = error;
    }
    // After a failure too: someone else may have answered it first. Stays busy
    // until the new status is in, so it can't be withdrawn twice.
    container
      ..invalidate(mySupplyRequestsProvider)
      ..invalidate(myOfferRequestsProvider);
    try {
      await container.read(myRequestsProvider.future);
    } on Object {
      // The screen shows why the list couldn't be loaded.
    }
    if (ref.mounted) state = SendState(failure: failure);
    return failure == null;
  }
}
