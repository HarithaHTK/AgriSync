import 'package:agrisync/core/api/api_providers.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final homeRepositoryProvider = Provider<HomeRepository>(
  (ref) => HomeRepository(ref.watch(apiProvider)),
);

class HomeRepository {
  HomeRepository(this._api);

  final AgriSyncApi _api;

  /// What needs you now: the first few of each kind, and how many there are.
  Future<HomeSummary> summary() => apiCall(() => _api.home.getHome());
}
