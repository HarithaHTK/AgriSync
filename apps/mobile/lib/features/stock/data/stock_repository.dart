import 'package:agrisync/core/api/api_providers.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final stockRepositoryProvider = Provider<StockRepository>(
  (ref) => StockRepository(ref.watch(apiProvider)),
);

class StockRepository {
  StockRepository(this._api);

  final AgriSyncApi _api;

  /// Lots with something left, or, with [used], those with nothing left.
  Future<List<StockLot>> lots({bool used = false}) => apiCall(
    () => _api.stock.getStockLots(
      view: used ? GetApiStockLotsView.history : GetApiStockLotsView.inStock,
    ),
  );

  /// What a seller or supplier is still waiting for, soonest first.
  /// Stock released to your needs, newest first.
  Future<List<StockAllocation>> allocations() =>
      apiCall(() => _api.stock.getStockAllocations());

  /// Stock you wasted, newest first.
  Future<List<WasteRecord>> waste() =>
      apiCall(() => _api.stock.getStockWaste());

  Future<List<SellerIncoming>> incoming() =>
      apiCall(_api.stock.getStockSellerIncoming);

  /// A buyer's supplies still to come, soonest first.
  Future<List<IncomingSupply>> deliveries() =>
      apiCall(_api.stock.getStockIncoming);

  /// Records a buyer's supply as arrived, which makes it a lot.
  Future<void> markSupplied(String id, UpdateSupplyStatusRequest request) =>
      apiCall(
        () => _api.supplyDemand.patchSuppliesByIdStatus(id: id, body: request),
      );

  Future<ReceiveStockResult> receive(ReceiveStockRequest request) =>
      apiCall(() => _api.stock.postStockSellerReceive(body: request));

  Future<StockLot> findByCode(String code) =>
      apiCall(() => _api.stock.getStockLotsByCodeByCode(code: code));

  Future<void> inspect(String id, InspectStockLotRequest request) => apiCall(
    () => _api.stock.patchStockLotsByIdInspection(id: id, body: request),
  );

  Future<void> sell(String id, SellStockRequest request) =>
      apiCall(() => _api.stock.postStockLotsByIdMarket(id: id, body: request));

  /// Throws away part of what is in the lot.
  Future<void> discard(String id, DiscardStockRequest request) =>
      apiCall(() => _api.stock.postStockLotsByIdDiscard(id: id, body: request));

  /// Throws away everything, including what is on the market and unsold.
  Future<void> wasteAll(String id, String reason) => apiCall(
    () => _api.stock.postStockLotsByIdWaste(
      id: id,
      body: WasteStockRequest(reason: reason),
    ),
  );
}
