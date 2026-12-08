import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/api/send_state.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/offers/application/offers_controller.dart';
import 'package:agrisync/features/orders/application/orders_controller.dart';
import 'package:agrisync/features/requests/application/received_controller.dart';
import 'package:agrisync/features/stock/application/stock_controller.dart';
import 'package:agrisync/features/stock/data/stock_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// What you are still waiting for, as the server orders it.
final incomingProvider = AsyncNotifierProvider<Incoming, List<SellerIncoming>>(
  Incoming.new,
);

class Incoming extends AsyncNotifier<List<SellerIncoming>> {
  @override
  Future<List<SellerIncoming>> build() {
    // Loaded again for the next person who signs in.
    ref.watch(sessionProvider.select((session) => session.value?.id));
    return ref.watch(stockRepositoryProvider).incoming();
  }
}

final receiveControllerProvider =
    NotifierProvider.autoDispose<ReceiveController, SendState>(
      ReceiveController.new,
    );

/// Taking in a delivery.
class ReceiveController extends Notifier<SendState> {
  @override
  SendState build() => const SendState();

  /// What became of it, or null with the reason in the state.
  Future<ReceiveStockResult?> receive(ReceiveStockRequest request) async {
    if (state.busy) return null;
    state = const SendState(busy: true);
    // Kept in hand, so the lists are refreshed even if the screen is closed.
    final container = ref.container;
    ReceiveStockResult? result;
    AppFailure? failure;
    try {
      result = await ref.read(stockRepositoryProvider).receive(request);
    } on AppFailure catch (error) {
      failure = error;
    }
    // After a failure too: it may have arrived, or been received elsewhere.
    // Receiving also changes lots, the order and what is on the market.
    container
      ..invalidate(incomingProvider)
      ..invalidate(lotsProvider)
      ..invalidate(usedLotsProvider)
      ..invalidate(ordersProvider)
      ..invalidate(myOffersProvider);
    invalidateReceived(container.invalidate);
    // Stays busy until the list is up to date, so it can't be received twice.
    try {
      await container.read(incomingProvider.future);
    } on Object {
      // The screen shows why the list couldn't be loaded.
    }
    if (ref.mounted) state = SendState(failure: failure);
    return result;
  }
}
