import 'dart:async';

import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';
import 'package:material_ui/material_ui.dart';

typedef Pin = ({double lat, double lng});

/// A Google map with one pin, which the person moves by tapping the map or
/// dragging the pin (M45). Shown only in builds with a maps key.
class PinMap extends StatefulWidget {
  const PinMap({required this.pin, required this.onPin, super.key});

  /// Where the pin is. Null puts no pin and shows all of Sri Lanka.
  final Pin? pin;

  /// Called with where the person put the pin. Null while the form is busy.
  final ValueChanged<Pin>? onPin;

  @override
  State<PinMap> createState() => _PinMapState();
}

class _PinMapState extends State<PinMap> {
  /// The middle of Sri Lanka, and a zoom that shows the whole island.
  static const _island = CameraPosition(target: LatLng(7.87, 80.77), zoom: 7);
  static const _close = 15.0;

  GoogleMapController? _map;

  /// Where the person last put the pin on the map, which needs no moving to.
  Pin? _put;

  /// Where the finger last touched the map, in logical pixels.
  Offset? _touch;

  @override
  void didUpdateWidget(PinMap old) {
    super.didUpdateWidget(old);
    // Goes to a pin put there from elsewhere, such as the phone's position
    // or a city, close enough to see the street.
    final pin = widget.pin;
    if (pin != null && pin != old.pin && pin != _put) {
      unawaited(
        _map?.animateCamera(
          CameraUpdate.newLatLngZoom(LatLng(pin.lat, pin.lng), _close),
        ),
      );
    }
  }

  @override
  void dispose() {
    _map?.dispose();
    super.dispose();
  }

  /// A tap on a town name, shop or other place on the map comes as a tap on
  /// that place, with only its Google id. The pin goes where the finger was.
  Future<void> _placeAtTouch() async {
    final (touch, map) = (_touch, _map);
    if (touch == null || map == null) return;
    // The map counts in the screen's pixels, not Flutter's.
    final ratio = MediaQuery.devicePixelRatioOf(context);
    final point = await map.getLatLng(
      ScreenCoordinate(
        x: (touch.dx * ratio).round(),
        y: (touch.dy * ratio).round(),
      ),
    );
    if (mounted) _place(point);
  }

  void _place(LatLng point) {
    final pin = (lat: point.latitude, lng: point.longitude);
    _put = pin;
    widget.onPin?.call(pin);
  }

  @override
  Widget build(BuildContext context) {
    final pin = widget.pin;
    return ClipRRect(
      borderRadius: Corners.card,
      child: SizedBox(
        height: Sizes.map,
        child: Listener(
          onPointerDown: (event) => _touch = event.localPosition,
          child: GoogleMap(
            initialCameraPosition: pin == null
                ? _island
                : CameraPosition(
                    target: LatLng(pin.lat, pin.lng),
                    zoom: _close,
                  ),
            onMapCreated: (map) => _map = map,
            // The map moves under a finger, not the form around it.
            gestureRecognizers: {
              Factory<OneSequenceGestureRecognizer>(EagerGestureRecognizer.new),
            },
            mapToolbarEnabled: false,
            myLocationButtonEnabled: false,
            onTap: widget.onPin == null ? null : _place,
            onPointOfInterestTap: widget.onPin == null
                ? null
                : (_) => unawaited(_placeAtTouch()),
            markers: {
              if (pin != null)
                Marker(
                  markerId: const MarkerId('pin'),
                  position: LatLng(pin.lat, pin.lng),
                  draggable: widget.onPin != null,
                  onDragEnd: _place,
                ),
            },
          ),
        ),
      ),
    );
  }
}
