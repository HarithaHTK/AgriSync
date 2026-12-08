import 'package:agrisync/core/api/api_providers.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final requestsRepositoryProvider = Provider<RequestsRepository>(
  (ref) => RequestsRepository(ref.watch(apiProvider)),
);

/// Requests to supply and requests for produce, both those you've sent and
/// those waiting for your answer.
class RequestsRepository {
  RequestsRepository(this._api);

  final AgriSyncApi _api;

  Future<List<SupplyRequest>> supplyRequests() =>
      apiCall(_api.supplyRequests.getSupplyRequestsMine);

  Future<List<OfferRequest>> offerRequests() =>
      apiCall(_api.produceOffers.getOfferRequestsMine);

  Future<void> withdrawSupplyRequest(String id) =>
      apiCall(() => _api.supplyRequests.postSupplyRequestsByIdWithdraw(id: id));

  Future<void> withdrawOfferRequest(String id) =>
      apiCall(() => _api.produceOffers.postOfferRequestsByIdWithdraw(id: id));

  Future<List<SupplyRequest>> receivedSupplyRequests() =>
      apiCall(_api.supplyRequests.getSupplyRequests);

  Future<List<OfferRequest>> receivedOfferRequests() =>
      apiCall(_api.produceOffers.getOfferRequests);

  /// [force] takes it even if it's more than is still needed.
  Future<void> acceptSupplyRequest(String id, {bool force = false}) => apiCall(
    () => _api.supplyRequests.postSupplyRequestsByIdAccept(
      id: id,
      body: AcceptSupplyRequestRequest(force: force),
    ),
  );

  Future<void> acceptOfferRequest(String id) =>
      apiCall(() => _api.produceOffers.postOfferRequestsByIdAccept(id: id));

  Future<void> rejectSupplyRequest(String id, String? reason) => apiCall(
    () => _api.supplyRequests.postSupplyRequestsByIdReject(
      id: id,
      body: RejectSupplyRequestRequest(reason: reason),
    ),
  );

  Future<void> rejectOfferRequest(String id, String? reason) => apiCall(
    () => _api.produceOffers.postOfferRequestsByIdReject(
      id: id,
      body: RejectOfferRequestRequest(reason: reason),
    ),
  );
}
