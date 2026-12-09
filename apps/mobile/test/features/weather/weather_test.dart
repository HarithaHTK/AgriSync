import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/weather/application/weather_controller.dart';
import 'package:agrisync/features/weather/data/phone_position.dart';
import 'package:agrisync/features/weather/data/weather_repository.dart';
import 'package:agrisync/features/weather/presentation/weather_button.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/fake_server.dart';
import '../../helpers/insights_fakes.dart';

void main() {
  group('repository', () {
    WeatherRepository with_(FakeServer server) => WeatherRepository(
      AgriSyncApi(
        Dio(BaseOptions(baseUrl: 'http://test'))..httpClientAdapter = server,
      ),
    );

    test('sends the position when there is one', () async {
      final server = FakeServer([FakeServer.json(200, testWeather().toJson())]);
      final summary = await with_(server).summary(lat: 6.9, lng: 79.9);
      expect(summary?.locations, hasLength(2));
      expect(server.requests.single.queryParameters, {'lat': 6.9, 'lng': 79.9});
    });

    test('is null when the server has no weather set up', () async {
      final server = FakeServer([FakeServer.json(503, null)]);
      expect(await with_(server).summary(), isNull);
    });

    test('fails as usual otherwise', () async {
      final server = FakeServer([FakeServer.json(500, null)]);
      await expectLater(with_(server).summary(), throwsA(isA<AppFailure>()));
    });
  });

  group('controller', () {
    late MockWeatherRepository weather;
    late FakePosition position;

    ProviderContainer container() {
      final auth = MockAuthRepository();
      when(auth.me).thenAnswer((_) async => testUser());
      final c = ProviderContainer(
        retry: (count, error) => null,
        overrides: [
          keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
          authRepositoryProvider.overrideWithValue(auth),
          weatherRepositoryProvider.overrideWithValue(weather),
          phonePositionProvider.overrideWithValue(position),
        ],
      );
      addTearDown(c.dispose);
      return c;
    }

    setUp(() {
      weather = MockWeatherRepository();
      when(
        () => weather.summary(
          lat: any(named: 'lat'),
          lng: any(named: 'lng'),
        ),
      ).thenAnswer((_) async => testWeather());
      position = FakePosition();
    });

    test('uses the position only when already allowed', () async {
      await container().read(weatherProvider.future);
      verify(() => weather.summary()).called(1);

      position.where = (lat: 6.9, lng: 79.9);
      await container().read(weatherProvider.future);
      verify(() => weather.summary(lat: 6.9, lng: 79.9)).called(1);
      expect(position.asked, 0);
    });

    test('asks, then loads again with the position', () async {
      final c = container();
      await c.read(weatherProvider.future);
      expect(
        await c.read(weatherProvider.notifier).useHere(),
        PositionAnswer.allowed,
      );
      await c.read(weatherProvider.future);
      verify(() => weather.summary(lat: 6.9, lng: 79.9)).called(1);
    });

    test('a refusal loads nothing again', () async {
      position.answer = PositionAnswer.denied;
      final c = container();
      await c.read(weatherProvider.future);
      await c.read(weatherProvider.notifier).useHere();
      verify(() => weather.summary()).called(1);
    });

    test('the bar shows the default place, else where you are', () {
      expect(testWeather().main?.name, 'Home farm');
      expect(
        testWeather(withDefault: false, here: true).main?.name,
        'Current location',
      );
      expect(testWeather(withDefault: false).main, isNull);
    });
  });

  test('a condition shows as what it looks like', () {
    IconData icon(String condition, {bool day = true}) => weatherIconFor(
      WeatherSpotNow.fromJson({
        'condition': condition,
        'description': null,
        'iconUri': null,
        'isDaytime': day,
        'temperature': null,
        'feelsLike': null,
        'humidity': null,
        'rainChance': null,
        'windKph': null,
        'windDirection': null,
      }),
    );
    expect(icon('LIGHT_RAIN'), Icons.water_drop_outlined);
    expect(icon('SCATTERED_THUNDERSTORMS'), Icons.thunderstorm_outlined);
    expect(icon('PARTLY_CLOUDY'), Icons.wb_cloudy_outlined);
    expect(icon('CLEAR'), Icons.wb_sunny_outlined);
    expect(icon('CLEAR', day: false), Icons.nightlight_outlined);
    expect(icon('SOMETHING_NEW'), Icons.cloud_outlined);
    expect(weatherIconFor(null), Icons.cloud_outlined);
  });
}
