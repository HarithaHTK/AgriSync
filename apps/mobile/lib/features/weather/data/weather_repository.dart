import 'package:agrisync/core/api/api_providers.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final weatherRepositoryProvider = Provider<WeatherRepository>(
  (ref) => WeatherRepository(ref.watch(apiProvider)),
);

class WeatherRepository {
  WeatherRepository(this._api);

  final AgriSyncApi _api;

  /// The weather at your saved locations and, given a position, where you
  /// are. Null when the server has no weather set up.
  Future<WeatherSummary?> summary({double? lat, double? lng}) async {
    try {
      return await apiCall(
        () => _api.weather.getWeatherSummary(lat: lat, lng: lng),
      );
    } on AppFailure catch (failure) {
      final cause = failure.cause;
      if (cause is DioException && cause.response?.statusCode == 503) {
        return null;
      }
      rethrow;
    }
  }
}
