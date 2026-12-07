import 'package:agrisync/core/api/api_providers.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final requestsRepositoryProvider = Provider<RequestsRepository>(
  (ref) => RequestsRepository(ref.watch(apiProvider)),
);

/// The requests you've sent: to supply others, and for their produce.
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
}
