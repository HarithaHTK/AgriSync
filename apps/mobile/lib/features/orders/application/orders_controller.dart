import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/api/order_state.dart';
import 'package:agrisync/core/api/send_state.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/offers/application/offers_controller.dart';
import 'package:agrisync/features/orders/data/orders_repository.dart';
import 'package:agrisync/features/produce_plans/application/produce_plans_controller.dart';
import 'package:agrisync/features/requests/application/received_controller.dart';
import 'package:agrisync/features/stock/application/incoming_controller.dart';
import 'package:agrisync/features/stock/application/stock_controller.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Your orders. Open ones come first, the next delivery at the top. The rest
/// stay as the server sends them.
final ordersProvider = AsyncNotifierProvider<Orders, List<SellerOrder>>(
  Orders.new,
);

class Orders extends AsyncNotifier<List<SellerOrder>> {
  @override
  Future<List<SellerOrder>> build() async {
    // Loaded again for the next person who signs in.
    ref.watch(sessionProvider.select((session) => session.value?.id));
    final orders = await ref.watch(ordersRepositoryProvider).list();
    return [
      ...orders.where(isOpenOrder).toList()
        ..sort((a, b) => a.date.compareTo(b.date)),
      ...orders.where((order) => !isOpenOrder(order)),
    ];
  }
}

/// The lots the server would use for this much of an order.
final orderStockPlanProvider = FutureProvider.autoDispose
    .family<OrderStockPlan, ({String id, num quantity})>((ref, asked) {
      ref.watch(sessionProvider.select((session) => session.value?.id));
      return ref
          .watch(ordersRepositoryProvider)
          .previewStock(asked.id, asked.quantity);
    });

final orderControllerProvider =
    NotifierProvider.autoDispose<OrderController, SendState>(
      OrderController.new,
    );

/// Changing an order's status, and finding what fills it.
class OrderController extends Notifier<SendState> {
  @override
  SendState build() => const SendState();

  Future<bool> setStatus(String id, SellerOrderStatus status) =>
      _send((orders) => orders.setStatus(id, status));

  Future<bool> assignStock(String id, AssignOrderStockRequest request) =>
      _send((orders) => orders.assignStock(id, request));

  Future<bool> addSupplier(String id, CreateOrderPieceRequest piece) =>
      _send((orders) => orders.addSupplier(id, piece));

  Future<bool> askMarket(String id, List<MarketRole> visibleTo) =>
      _send((orders) => orders.askMarket(id, visibleTo));

  /// True if it was saved.
  Future<bool> _send(
    Future<void> Function(OrdersRepository orders) send,
  ) async {
    if (state.busy) return false;
    state = const SendState(busy: true);
    // Kept in hand, so the orders are refreshed even if the screen is closed.
    final container = ref.container;
    AppFailure? failure;
    try {
      await send(ref.read(ordersRepositoryProvider));
    } on AppFailure catch (error) {
      failure = error;
    }
    // After a failure too: the order or the stock may have changed. An order
    // also moves stock, offers, crops and requests waiting on it. Stays busy
    // until the orders are up to date.
    container
      ..invalidate(ordersProvider)
      ..invalidate(incomingProvider)
      ..invalidate(lotsProvider)
      ..invalidate(usedLotsProvider)
      ..invalidate(myOffersProvider)
      ..invalidate(producePlansProvider);
    invalidateReceived(container.invalidate);
    // A refused assignment is shown the lots as they are now.
    if (failure != null) container.invalidate(orderStockPlanProvider);
    try {
      await container.read(ordersProvider.future);
    } on Object {
      // The screen shows why the orders couldn't be loaded.
    }
    if (ref.mounted) state = SendState(failure: failure);
    return failure == null;
  }
}
