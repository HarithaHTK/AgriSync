import 'package:agrisync/core/api/api_providers.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final producePlansRepositoryProvider = Provider<ProducePlansRepository>(
  (ref) => ProducePlansRepository(ref.watch(apiProvider)),
);

class ProducePlansRepository {
  ProducePlansRepository(this._api);

  final AgriSyncApi _api;

  Future<List<ProducePlan>> list() =>
      apiCall(_api.producePlans.getProducePlans);

  Future<void> create(CreateProducePlanRequest request) =>
      apiCall(() => _api.producePlans.postProducePlans(body: request));

  /// Returns the crop as it is now, with its lot once harvested.
  Future<ProducePlan> setStatus(
    String id,
    UpdateProducePlanStatusRequest request,
  ) => apiCall(
    () => _api.producePlans.postProducePlansByIdStatus(id: id, body: request),
  );
}
