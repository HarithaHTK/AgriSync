import 'dart:async';

import 'package:agrisync/app/app.dart';
import 'package:agrisync/app/splash_screen.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/locations/application/locations_controller.dart';
import 'package:agrisync/features/locations/data/locations_repository.dart';
import 'package:agrisync/features/weather/data/phone_position.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/home_fakes.dart';
import '../../helpers/insights_fakes.dart';
import '../../helpers/location_fakes.dart';
import '../../helpers/pump.dart';

const _offline = AppFailure(FailureKind.connection);
const _offlineText =
    "Can't reach the server. Check your connection and try again.";

void main() {
  late MockLocationsRepository locations;
  late FakePosition position;

  setUpAll(() {
    registerFallbackValue(
      const CreateLocationRequest(
        name: '',
        address: '',
        addressLine1: '',
        city: '',
        district: '',
        province: '',
        latitude: 0,
        longitude: 0,
      ),
    );
    registerFallbackValue(const UpdateLocationRequest());
  });

  setUp(() {
    locations = MockLocationsRepository();
    position = FakePosition();
    when(locations.list).thenAnswer(
      (_) async => [
        testLocation(),
        testLocation(
          id: 'loc-2',
          name: 'Town store',
          isDefault: false,
          city: 'Colombo',
          district: 'Colombo',
          province: 'Western',
          latitude: 6.93,
          longitude: 79.85,
        ),
      ],
    );
    when(locations.regions).thenAnswer((_) async => testRegions());
    when(() => locations.create(any())).thenAnswer((_) async {});
    when(() => locations.update(any(), any())).thenAnswer((_) async {});
    when(() => locations.delete(any())).thenAnswer((_) async {});
  });

  Future<void> tap(WidgetTester tester, Finder finder) async {
    await tester.ensureVisible(finder);
    await tester.pumpAndSettle();
    await tester.tap(finder);
    await tester.pumpAndSettle();
  }

  Finder button(String label) => find.widgetWithText(FilledButton, label);
  Finder outlined(String label) => find.widgetWithText(OutlinedButton, label);

  Future<void> openLocations(
    WidgetTester tester, {
    double textScale = 1,
    bool settle = true,
  }) async {
    final auth = MockAuthRepository();
    when(auth.me).thenAnswer((_) async => testUser());
    tester.useSmallPhone(textScale: textScale);
    await tester.pumpWidget(
      ProviderScope(
        retry: (count, error) => null,
        overrides: [
          keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
          authRepositoryProvider.overrideWithValue(auth),
          locationsRepositoryProvider.overrideWithValue(locations),
          // Widget tests can't show a Google map.
          mapsEnabledProvider.overrideWithValue(false),
          ...quietHome(position: position),
        ],
        child: const AgriSyncApp(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.pump(splashDuration);
    await tester.pumpAndSettle();
    await tap(tester, find.text('More'));
    // Further down the menu with large text.
    await tester.scrollUntilVisible(
      find.text('Locations'),
      100,
      scrollable: find.byType(Scrollable).last,
    );
    // Clear of the tab bar.
    await Scrollable.ensureVisible(
      tester.element(find.text('Locations')),
      alignment: 0.5,
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Locations'));
    if (settle) {
      await tester.pumpAndSettle();
    } else {
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
    }
  }

  Future<void> choose(WidgetTester tester, String field, String value) async {
    await tap(
      tester,
      find
          .descendant(
            of: find.ancestor(
              of: find.text(field),
              matching: find.byType(Column),
            ),
            matching: find.byType(DropdownButtonFormField<String>),
          )
          .first,
    );
    await tester.tap(find.text(value).last);
    await tester.pumpAndSettle();
  }

  Future<void> type(WidgetTester tester, String field, String text) async {
    final input = find.descendant(
      of: find.ancestor(of: find.text(field), matching: find.byType(Column)),
      matching: find.byType(TextField),
    );
    await tester.ensureVisible(input.first);
    await tester.enterText(input.first, text);
    await tester.pump();
  }

  group('list', () {
    testWidgets('loading', (tester) async {
      final answer = Completer<List<UserLocation>>();
      when(locations.list).thenAnswer((_) => answer.future);
      await openLocations(tester, settle: false);
      expect(find.byType(LoadingRows), findsOneWidget);
      answer.complete([]);
    });

    testWidgets('shows each place, the default marked', (tester) async {
      await openLocations(tester);
      expect(find.text('Home farm'), findsOneWidget);
      expect(find.text('Town store'), findsOneWidget);
      expect(find.text('Default'), findsOneWidget);
      expect(
        find.text('12 Temple Road, Colombo, Colombo District, Sri Lanka'),
        findsOneWidget,
      );
    });

    testWidgets('empty', (tester) async {
      when(locations.list).thenAnswer((_) async => []);
      await openLocations(tester);
      expect(
        find.text(
          'No saved places yet. Add your farm, shop or store to see the '
          'weather there.',
        ),
        findsOneWidget,
      );
      expect(button('Add location'), findsOneWidget);
    });

    testWidgets('error, then retry', (tester) async {
      when(locations.list).thenThrow(_offline);
      await openLocations(tester);
      expect(find.text(_offlineText), findsOneWidget);
      when(locations.list).thenAnswer((_) async => [testLocation()]);
      await tap(tester, find.text('Try again'));
      expect(find.text('Home farm'), findsOneWidget);
    });
  });

  group('add', () {
    Future<void> openAdd(WidgetTester tester, {double textScale = 1}) async {
      await openLocations(tester, textScale: textScale);
      await tap(tester, button('Add location'));
    }

    testWidgets('says what is missing', (tester) async {
      await openAdd(tester);
      await tap(tester, button('Add location'));
      expect(find.text('Enter a name for the place.'), findsOneWidget);
      expect(find.text('Enter the address.'), findsOneWidget);
      expect(
        find.text('Choose the province, district and city.'),
        findsOneWidget,
      );
      expect(
        find.text('Mark the place on the map, or use where you are now.'),
        findsOneWidget,
      );
      verifyNever(() => locations.create(any()));
    });

    testWidgets('the phone position fills the nearest city', (tester) async {
      position.where = (lat: 7.271, lng: 80.601);
      await openAdd(tester);
      await tap(tester, outlined('Use where I am now'));
      expect(position.asked, 1);
      expect(find.text('Peradeniya'), findsOneWidget);
      expect(find.text('Central'), findsOneWidget);

      await type(tester, 'Name', 'Hill farm');
      await type(tester, 'Address', '4 Lake Road');
      await tap(tester, button('Add location'));

      final sent =
          verify(() => locations.create(captureAny())).captured.single
              as CreateLocationRequest;
      expect(sent.name, 'Hill farm');
      expect(sent.addressLine1, '4 Lake Road');
      expect(sent.addressLine2, isNull);
      expect(sent.city, 'Peradeniya');
      expect(sent.district, 'Kandy');
      expect(sent.province, 'Central');
      expect(sent.latitude, 7.271);
      expect(sent.longitude, 80.601);
      expect(
        sent.address,
        '4 Lake Road, Peradeniya, Kandy District, Sri Lanka',
      );
      expect(find.text('Location added'), findsOneWidget);
      // Back on the list.
      expect(button('Add location'), findsOneWidget);
    });

    testWidgets('without a map, the city is the place', (tester) async {
      await openAdd(tester);
      await choose(tester, 'Province', 'Western');
      await choose(tester, 'District', 'Colombo');
      await choose(tester, 'City', 'Colombo');
      await type(tester, 'Name', 'Shop');
      await type(tester, 'Address', '1 Main Street');
      await tap(tester, button('Add location'));

      final sent =
          verify(() => locations.create(captureAny())).captured.single
              as CreateLocationRequest;
      expect((sent.latitude, sent.longitude), (6.93, 79.85));
      expect(sent.city, 'Colombo');
    });

    testWidgets('a refused position says what to do', (tester) async {
      position.answer = PositionAnswer.blocked;
      await openAdd(tester);
      await tap(tester, outlined('Use where I am now'));
      expect(
        find.textContaining('Location is not allowed for AgriSync'),
        findsOneWidget,
      );
      expect(find.text('Open settings'), findsOneWidget);
    });

    testWidgets("shows the server's reason", (tester) async {
      when(() => locations.create(any())).thenThrow(_offline);
      position.where = (lat: 7.29, lng: 80.63);
      await openAdd(tester);
      await tap(tester, outlined('Use where I am now'));
      await type(tester, 'Name', 'Hill farm');
      await type(tester, 'Address', '4 Lake Road');
      await tap(tester, button('Add location'));
      expect(find.text(_offlineText), findsOneWidget);
      // Still on the form, with what was typed.
      expect(find.text('Hill farm'), findsOneWidget);
    });

    testWidgets('regions error, then retry', (tester) async {
      when(locations.regions).thenThrow(_offline);
      await openAdd(tester);
      expect(
        find.textContaining("The list of cities couldn't be loaded."),
        findsOneWidget,
      );
      when(locations.regions).thenAnswer((_) async => testRegions());
      await tap(tester, find.text('Try again'));
      expect(button('Add location'), findsOneWidget);
    });

    testWidgets('fits at 200% text', (tester) async {
      await openAdd(tester, textScale: 2);
      expect(tester.takeException(), isNull);
    });
  });

  group('edit', () {
    Future<void> openEdit(WidgetTester tester, String name) async {
      await openLocations(tester);
      await tap(tester, find.text(name));
    }

    testWidgets('saves the changes', (tester) async {
      await openEdit(tester, 'Home farm');
      expect(find.text('Edit location'), findsOneWidget);
      expect(find.text('Kandy'), findsWidgets);
      // The default can't be made default again.
      expect(outlined('Make default'), findsNothing);

      await type(tester, 'Name', 'Old farm');
      await tap(tester, button('Save changes'));
      final sent =
          verify(() => locations.update('loc-1', captureAny())).captured.single
              as UpdateLocationRequest;
      expect(sent.name, 'Old farm');
      expect(sent.city, 'Kandy');
      expect(sent.latitude, 7.29);
      // The pin didn't move, so Google's place stays.
      expect(sent.placeId, isNull);
      expect(find.text('Changes saved'), findsOneWidget);
    });

    testWidgets('makes another place the default', (tester) async {
      await openEdit(tester, 'Town store');
      await tap(tester, outlined('Make default'));
      final sent =
          verify(() => locations.update('loc-2', captureAny())).captured.single
              as UpdateLocationRequest;
      expect(sent.isDefault, isTrue);
      expect(sent.name, isNull);
      expect(
        find.text('Town store is your default location now.'),
        findsOneWidget,
      );
    });

    testWidgets('deletes after asking', (tester) async {
      await openEdit(tester, 'Home farm');
      await tap(tester, outlined('Delete location'));
      expect(find.text('Delete Home farm?'), findsOneWidget);
      expect(
        find.text('Your oldest other location becomes the default.'),
        findsOneWidget,
      );
      verifyNever(() => locations.delete(any()));
      await tap(tester, find.text('Delete location').last);
      verify(() => locations.delete('loc-1')).called(1);
      expect(find.text('Location deleted'), findsOneWidget);
    });
  });

  group('regions', () {
    final regions = Regions(testRegions());

    test('the nearest city, with its district and province', () {
      expect(regions.nearest(6.95, 80.77), (
        city: 'Nuwara Eliya',
        district: 'Nuwara Eliya',
        province: 'Central',
      ));
      expect(regions.nearest(6.9, 79.9)?.city, 'Colombo');
      // Far from any city, as outside Sri Lanka.
      expect(regions.nearest(37.4, -122.1), isNull);
    });

    test('each list follows the one above it', () {
      expect(
        [for (final d in regions.districtsOf('Central')) d.name],
        ['Kandy', 'Nuwara Eliya'],
      );
      expect(
        [for (final c in regions.citiesOf('Kandy')) c.name],
        ['Kandy', 'Peradeniya'],
      );
      expect(regions.citiesOf(null), isEmpty);
    });

    test('the address leaves out what is empty', () {
      expect(
        buildAddress(
          line1: '1 Main Street',
          line2: '',
          city: 'Colombo',
          district: 'Colombo',
          country: 'Sri Lanka',
        ),
        '1 Main Street, Colombo, Colombo District, Sri Lanka',
      );
    });
  });
}
