import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';

final phonePositionProvider = Provider<PhonePosition>(
  (ref) => const PhonePosition(),
);

/// Where the phone is, for the weather there. Rough is enough, and nothing
/// is asked unless the person chooses to see it (M44).
class PhonePosition {
  const PhonePosition();

  /// Where the phone is, if the person has allowed it and location is on.
  /// Never asks, never throws: null when it can't be had quickly.
  ///
  /// The last known position is enough for the weather. [fresh] asks the
  /// phone where it is now, for placing a location.
  Future<({double lat, double lng})?> ifAllowed({bool fresh = false}) async {
    try {
      if (!await _allowed() || !await Geolocator.isLocationServiceEnabled()) {
        return null;
      }
      // Low for the weather, which needs only the town. High for placing a
      // location: it may use GPS, which works in a field without Wi-Fi.
      // Google may ask to turn on its location accuracy first.
      Future<Position> now() => Geolocator.getCurrentPosition(
        locationSettings: LocationSettings(
          accuracy: fresh ? LocationAccuracy.high : LocationAccuracy.low,
          timeLimit: const Duration(seconds: 8),
        ),
      );
      Position? position;
      if (fresh) {
        try {
          position = await now();
        } on Exception {
          // Where the phone last was is better than nothing.
        }
      }
      position ??=
          await Geolocator.getLastKnownPosition() ??
          (fresh ? null : await now());
      if (position == null) return null;
      // For the weather, three decimals (about 100 m), as the web portal
      // sends. A location keeps where the phone is.
      double round(double v) => fresh ? v : (v * 1000).roundToDouble() / 1000;
      return (lat: round(position.latitude), lng: round(position.longitude));
    } on Exception {
      return null;
    }
  }

  /// Asks for the phone's position, once the person chose to use it.
  Future<PositionAnswer> ask() async {
    try {
      if (!await Geolocator.isLocationServiceEnabled()) {
        return PositionAnswer.locationOff;
      }
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      return switch (permission) {
        LocationPermission.always ||
        LocationPermission.whileInUse => PositionAnswer.allowed,
        LocationPermission.deniedForever => PositionAnswer.blocked,
        _ => PositionAnswer.denied,
      };
    } on Exception {
      return PositionAnswer.denied;
    }
  }

  /// The app's page in the phone's settings, to allow it after "never".
  Future<void> openSettings() async {
    await Geolocator.openAppSettings();
  }

  Future<bool> _allowed() async {
    final permission = await Geolocator.checkPermission();
    return permission == LocationPermission.always ||
        permission == LocationPermission.whileInUse;
  }
}

enum PositionAnswer {
  allowed,
  denied,

  /// The person chose "don't ask again": only the phone's settings can
  /// change it.
  blocked,

  /// Location is turned off on the phone.
  locationOff,
}
