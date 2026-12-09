import 'package:agrisync/core/api/api_providers.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final locationsRepositoryProvider = Provider<LocationsRepository>(
  (ref) => LocationsRepository(ref.watch(apiProvider)),
);

class LocationsRepository {
  LocationsRepository(this._api);

  final AgriSyncApi _api;

  /// Default first, then by name.
  Future<List<UserLocation>> list() => apiCall(_api.locations.getLocations);

  /// Sri Lanka's provinces, districts and cities, which the form chooses from.
  Future<SriLankaRegions> regions() =>
      apiCall(_api.locations.getLocationsRegions);

  Future<void> create(CreateLocationRequest request) =>
      apiCall(() => _api.locations.postLocations(body: request));

  Future<void> update(String id, UpdateLocationRequest request) =>
      apiCall(() => _api.locations.patchLocationsById(id: id, body: request));

  /// Deleting the default makes the oldest remaining location the default.
  Future<void> delete(String id) =>
      apiCall(() => _api.locations.deleteLocationsById(id: id));
}
