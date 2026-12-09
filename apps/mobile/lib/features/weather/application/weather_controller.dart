import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/weather/data/phone_position.dart';
import 'package:agrisync/features/weather/data/weather_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// The weather for Home's top bar. Null when the server has no weather set
/// up, and then the bar shows none.
final weatherProvider =
    AsyncNotifierProvider<WeatherController, WeatherSummary?>(
      WeatherController.new,
    );

class WeatherController extends AsyncNotifier<WeatherSummary?> {
  @override
  Future<WeatherSummary?> build() async {
    // Loaded again for the next person who signs in.
    ref.watch(sessionProvider.select((session) => session.value?.id));
    final here = await ref.watch(phonePositionProvider).ifAllowed();
    return ref
        .watch(weatherRepositoryProvider)
        .summary(lat: here?.lat, lng: here?.lng);
  }

  /// Asks for the phone's position, and adds the weather there if allowed.
  Future<PositionAnswer> useHere() async {
    final answer = await ref.read(phonePositionProvider).ask();
    if (answer == PositionAnswer.allowed && ref.mounted) ref.invalidateSelf();
    return answer;
  }
}

extension WeatherSummaryMain on WeatherSummary {
  /// What the bar shows: the default location, else where you are, as on
  /// the web portal. Null when there is neither.
  WeatherSpot? get main =>
      locations.where((spot) => spot.isDefault).firstOrNull ?? here;

  /// Where you are, as a spot like the saved ones. Null without a position.
  WeatherSpot? get here => switch (current) {
    final c? => WeatherSpot.fromJson(c.toJson()),
    null => null,
  };

  /// Where you are first, then every saved location.
  List<WeatherSpot> get spots => [?here, ...locations];
}
