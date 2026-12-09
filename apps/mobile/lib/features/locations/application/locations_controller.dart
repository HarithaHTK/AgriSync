import 'dart:math' as math;

import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/api/send_state.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/locations/data/locations_repository.dart';
import 'package:agrisync/features/weather/application/weather_controller.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Whether this build can show a Google map: only on Android, and only when
/// built with `--dart-define=MAPS_API_KEY=...` (M45). Without it the form
/// takes the position from the phone or the chosen city.
final mapsEnabledProvider = Provider<bool>(
  (ref) =>
      defaultTargetPlatform == TargetPlatform.android &&
      const String.fromEnvironment('MAPS_API_KEY').isNotEmpty,
);

/// Your saved locations, the default first, as the server sends them.
final locationsProvider = FutureProvider<List<UserLocation>>((ref) {
  // Loaded again for the next person who signs in.
  ref.watch(sessionProvider.select((session) => session.value?.id));
  return ref.watch(locationsRepositoryProvider).list();
});

/// Sri Lanka's provinces, districts and cities. They don't change while the
/// app runs, so they are loaded once.
final regionsProvider = FutureProvider<Regions>(
  (ref) async =>
      Regions(await ref.watch(locationsRepositoryProvider).regions()),
);

/// The regions, looked up the way the form needs them.
class Regions {
  Regions(this.all);

  final SriLankaRegions all;

  List<SriLankaProvince> get provinces => all.provinces;

  List<SriLankaDistrict> districtsOf(String? province) {
    final id = all.provinces.where((p) => p.name == province).firstOrNull?.id;
    return [
      for (final district in all.districts)
        if (district.provinceId == id) district,
    ];
  }

  List<SriLankaCity> citiesOf(String? district) {
    final id = all.districts.where((d) => d.name == district).firstOrNull?.id;
    return [
      for (final city in all.cities)
        if (city.districtId == id) city,
    ];
  }

  SriLankaCity? city(String? name, String? district) =>
      citiesOf(district).where((city) => city.name == name).firstOrNull;

  /// The city closest to a point, with its district and province: a
  /// suggestion for the form, which the person can change. Null when no city
  /// is within about 50 km, as for a point outside Sri Lanka.
  Place? nearest(double lat, double lng) {
    SriLankaCity? best;
    var bestDistance = double.infinity;
    for (final city in all.cities) {
      final (cityLat, cityLng) = (city.lat, city.lng);
      if (cityLat == null || cityLng == null) continue;
      // Near the equator a flat distance orders cities well enough.
      final dLat = cityLat - lat;
      final dLng = (cityLng - lng) * math.cos(lat * math.pi / 180);
      final distance = dLat * dLat + dLng * dLng;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = city;
      }
    }
    // Half a degree is about 55 km.
    if (best == null || bestDistance > 0.5 * 0.5) return null;
    final district = all.districts
        .where((d) => d.id == best!.districtId)
        .firstOrNull;
    final province = all.provinces
        .where((p) => p.id == district?.provinceId)
        .firstOrNull;
    if (district == null || province == null) return null;
    return (city: best.name, district: district.name, province: province.name);
  }
}

typedef Place = ({String city, String district, String province});

/// One line for a location, like the web portal's: the address lines, the
/// city and district, and the country, leaving out what is empty.
String buildAddress({
  required String line1,
  String? line2,
  String? city,
  String? district,
  required String country,
}) => [
  line1,
  line2,
  city,
  if (district != null && district.isNotEmpty) '$district District',
  country,
].where((part) => part != null && part.trim().isNotEmpty).join(', ');

final locationControllerProvider =
    NotifierProvider.autoDispose<LocationController, SendState>(
      LocationController.new,
    );

/// Adds, changes and deletes a location. Each returns true if it was done.
class LocationController extends Notifier<SendState> {
  @override
  SendState build() => const SendState();

  Future<bool> create(CreateLocationRequest request) =>
      _send((repository) => repository.create(request));

  Future<bool> update(String id, UpdateLocationRequest request) =>
      _send((repository) => repository.update(id, request));

  Future<bool> makeDefault(String id) => _send(
    (repository) =>
        repository.update(id, const UpdateLocationRequest(isDefault: true)),
  );

  Future<bool> delete(String id) =>
      _send((repository) => repository.delete(id));

  Future<bool> _send(
    Future<void> Function(LocationsRepository repository) send,
  ) async {
    if (state.busy) return false;
    state = const SendState(busy: true);
    // Kept in hand, so the lists are refreshed even if the screen is closed.
    final container = ref.container;
    try {
      await send(ref.read(locationsRepositoryProvider));
      if (ref.mounted) state = const SendState();
      return true;
    } on AppFailure catch (failure) {
      if (ref.mounted) state = SendState(failure: failure);
      return false;
    } finally {
      // After a failure too: a timed out send may have arrived. The weather
      // shows each location, and the default one in the bar.
      container
        ..invalidate(locationsProvider)
        ..invalidate(weatherProvider);
    }
  }
}
