import 'package:agrisync/core/api/api_providers.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final ordersRepositoryProvider = Provider<OrdersRepository>(
  (ref) => OrdersRepository(ref.watch(apiProvider)),
);

class OrdersRepository {
  OrdersRepository(this._api);

  final AgriSyncApi _api;

  /// Orders you have to deliver, newest first.
  Future<List<SellerOrder>> list() => apiCall(() => _api.orders.getOrders());

  Future<void> setStatus(String id, SellerOrderStatus status) => apiCall(
    () => _api.orders.patchOrdersById(
      id: id,
      body: UpdateOrderRequest(status: status),
    ),
  );

  /// Records part of the order as coming from a supplier you know.
  Future<void> addSupplier(String id, CreateOrderPieceRequest piece) =>
      apiCall(() => _api.orders.postOrdersByIdPieces(id: id, body: piece));

  /// Lets others offer to supply what the order still lacks.
  Future<void> askMarket(String id, List<MarketRole> visibleTo) => apiCall(
    () => _api.feed.postFeedOrders(
      body: PublishOrderPostRequest(orderId: id, visibleTo: visibleTo),
    ),
  );

  /// Which of your lots would cover this much of the order. Changes nothing.
  Future<OrderStockPlan> previewStock(String id, num quantity) => apiCall(
    () => _api.orders.postOrdersByIdStockPreview(
      id: id,
      body: AssignOrderStockRequest(quantity: quantity),
    ),
  );

  Future<void> assignStock(String id, AssignOrderStockRequest request) =>
      apiCall(() => _api.orders.postOrdersByIdStock(id: id, body: request));
}
