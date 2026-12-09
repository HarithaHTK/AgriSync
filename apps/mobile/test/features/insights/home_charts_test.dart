import 'dart:async';

import 'package:agrisync/app/app.dart';
import 'package:agrisync/app/splash_screen.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/widgets/charts.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/home/data/home_repository.dart';
import 'package:agrisync/features/insights/data/insights_repository.dart';
import 'package:agrisync/features/weather/data/phone_position.dart';
import 'package:agrisync/features/weather/data/weather_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/assistant_fakes.dart';
import '../../helpers/auth_fakes.dart';
import '../../helpers/home_fakes.dart';
import '../../helpers/insights_fakes.dart';
import '../../helpers/market_fakes.dart';
import '../../helpers/notification_fakes.dart';
import '../../helpers/pump.dart';

const _offline = AppFailure(FailureKind.connection);
const _offlineText =
    "Can't reach the server. Check your connection and try again.";

void main() {
  late MockInsightsRepository insights;
  late MockWeatherRepository weather;
  late FakePosition position;

  setUp(() {
    insights = MockInsightsRepository();
    when(insights.market).thenAnswer(
      (_) async => testInsights(
        products: [
          testProductInsight(),
          testProductInsight(
            product: 'Beans',
            status: 'NO_DEMAND',
            needed: 0,
            balance: 50,
          ),
        ],
      ),
    );
    when(insights.finance).thenAnswer((_) async => testFinance());
    when(insights.stock).thenAnswer((_) async => [testStockInsight()]);
    when(insights.produce).thenAnswer((_) async => testProduce());
    weather = MockWeatherRepository();
    when(
      () => weather.summary(
        lat: any(named: 'lat'),
        lng: any(named: 'lng'),
      ),
    ).thenAnswer((_) async => testWeather());
    position = FakePosition();
  });

  Future<void> openHome(
    WidgetTester tester, {
    Role role = Role.supplier,
  }) async {
    final auth = MockAuthRepository();
    when(auth.me).thenAnswer((_) async => testUser(role: role));
    final home = MockHomeRepository();
    when(home.summary).thenAnswer((_) async => testHome());
    tester.useSmallPhone();
    await tester.pumpWidget(
      ProviderScope(
        retry: (count, error) => null,
        overrides: [
          keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
          authRepositoryProvider.overrideWithValue(auth),
          homeRepositoryProvider.overrideWithValue(home),
          insightsRepositoryProvider.overrideWithValue(insights),
          weatherRepositoryProvider.overrideWithValue(weather),
          phonePositionProvider.overrideWithValue(position),
          noAssistant(),
          noNotifications(),
        ],
        child: const AgriSyncApp(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.pump(splashDuration);
    await tester.pumpAndSettle();
  }

  Future<void> tap(WidgetTester tester, Finder finder) async {
    await tester.ensureVisible(finder);
    await tester.pumpAndSettle();
    await tester.tap(finder);
    await tester.pumpAndSettle();
  }

  /// The headings of the chart sections, top to bottom.
  List<String> sections(WidgetTester tester) {
    const all = ['Market', 'Produce', 'Business', 'Stocks'];
    final found = <(double, String)>[];
    for (final name in all) {
      final heading = find.descendant(
        of: find.byType(ListView),
        matching: find.text(name),
      );
      if (heading.evaluate().isNotEmpty) {
        found.add((tester.getTopLeft(heading.first).dy, name));
      }
    }
    found.sort((a, b) => a.$1.compareTo(b.$1));
    return [for (final (_, name) in found) name];
  }

  group('charts', () {
    testWidgets('a supplier has the portal home page sections, in order', (
      tester,
    ) async {
      await openHome(tester);
      expect(sections(tester), ['Market', 'Produce', 'Business', 'Stocks']);
      await tester.scrollUntilVisible(
        find.text('Harvest pipeline by product'),
        200,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.text('Crops growing'), findsOneWidget);
      expect(find.text(_offlineText), findsNothing);
    });

    testWidgets('a seller has no produce', (tester) async {
      await openHome(tester, role: Role.seller);
      expect(sections(tester), ['Market', 'Business', 'Stocks']);
      verifyNever(insights.produce);
    });

    testWidgets('a buyer starts with the business', (tester) async {
      await openHome(tester, role: Role.buyer);
      expect(sections(tester), ['Business', 'Stocks', 'Market']);
    });

    testWidgets('come after the to-do list', (tester) async {
      await openHome(tester);
      expect(
        tester.getTopLeft(find.text('Nothing needs you right now.')).dy,
        lessThan(tester.getTopLeft(find.text('Market').first).dy),
      );
    });

    testWidgets('show the figures the server sends', (tester) async {
      await openHome(tester, role: Role.seller);
      await tester.scrollUntilVisible(
        find.text('Paid for stock'),
        200,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.text('Rs. 10,000.00'), findsWidgets);
      expect(find.text('Rs. 1,500.00'), findsOneWidget);
    });

    testWidgets('Numbers shows a chart exactly', (tester) async {
      await openHome(tester, role: Role.seller);
      final card = find.widgetWithText(ChartCard, 'Demand vs supply');
      await tap(
        tester,
        find.descendant(of: card, matching: find.text('Numbers')),
      );
      final sheet = find.byType(BottomSheet);
      Finder inSheet(String text) =>
          find.descendant(of: sheet, matching: find.text(text));
      expect(inSheet('Tomatoes'), findsOneWidget);
      expect(inSheet('Needed'), findsOneWidget);
      expect(inSheet('200 kg'), findsOneWidget);
      expect(inSheet('For sale now'), findsOneWidget);
      expect(inSheet('50 kg'), findsOneWidget);
      expect(inSheet('30 kg'), findsOneWidget);
    });

    testWidgets('say when there is nothing to show', (tester) async {
      when(insights.market).thenAnswer((_) async => testInsights());
      when(insights.stock).thenAnswer((_) async => []);
      await openHome(tester, role: Role.seller);
      await tester.scrollUntilVisible(
        find.text(
          'No stock recorded yet. Stock you receive into My stocks shows up '
          'here.',
        ),
        200,
        scrollable: find.byType(Scrollable).first,
      );
      expect(
        find.text(
          'Nothing on the market yet. Demand posts and offers show up here '
          'as people post them.',
        ),
        findsOneWidget,
      );
    });

    testWidgets('a section that fails says why, and tries again', (
      tester,
    ) async {
      when(insights.market).thenThrow(_offline);
      await openHome(tester, role: Role.seller);
      expect(find.text(_offlineText), findsOneWidget);
      when(insights.market).thenAnswer((_) async => testInsights());
      await tap(tester, find.text('Try again'));
      expect(find.text(_offlineText), findsNothing);
      // The others still show.
      expect(find.text('Business'), findsOneWidget);
    });

    testWidgets('a section loading shows rows', (tester) async {
      final answer = Completer<MarketInsights>();
      when(insights.market).thenAnswer((_) => answer.future);
      await openHome(tester, role: Role.seller);
      expect(find.text('Demand vs supply'), findsNothing);
      answer.complete(testInsights(products: [testProductInsight()]));
      await tester.pumpAndSettle();
      expect(find.text('Demand vs supply'), findsOneWidget);
    });
  });

  group('weather', () {
    testWidgets('shows the default place', (tester) async {
      await openHome(tester);
      expect(find.text('24°'), findsOneWidget);
      expect(
        find.bySemanticsLabel('Weather at Home farm: 24°. Show every place.'),
        findsOneWidget,
      );
    });

    testWidgets('shows nothing when the server has no weather', (tester) async {
      when(
        () => weather.summary(
          lat: any(named: 'lat'),
          lng: any(named: 'lng'),
        ),
      ).thenAnswer((_) async => null);
      await openHome(tester);
      expect(find.byIcon(Icons.place_outlined), findsNothing);
      expect(find.textContaining('°'), findsNothing);
    });

    testWidgets('lists every place', (tester) async {
      await openHome(tester);
      await tap(tester, find.text('24°'));
      expect(find.text('Home farm'), findsOneWidget);
      expect(find.text('Default'), findsOneWidget);
      expect(find.text('24°, Light rain'), findsOneWidget);
      expect(find.text('60% chance of rain'), findsOneWidget);
      expect(find.text('Weather unavailable'), findsOneWidget);
      expect(find.text('Manage locations'), findsOneWidget);
    });

    testWidgets('asks for the position only when chosen, then adds it', (
      tester,
    ) async {
      await openHome(tester);
      expect(position.asked, 0);
      verify(() => weather.summary()).called(1);
      when(() => weather.summary(lat: 6.9, lng: 79.9))
          .thenAnswer((_) async => testWeather(here: true));
      await tap(tester, find.text('24°'));
      await tap(tester, find.text('Show the weather where you are'));
      expect(position.asked, 1);
      expect(find.text('Where you are'), findsOneWidget);
      expect(find.text('31°, Sunny'), findsOneWidget);
      expect(find.text('Show the weather where you are'), findsNothing);
    });

    testWidgets('says why without the position', (tester) async {
      position.answer = PositionAnswer.blocked;
      await openHome(tester);
      await tap(tester, find.text('24°'));
      await tap(tester, find.text('Show the weather where you are'));
      expect(
        find.text(
          "Location is not allowed for AgriSync. Allow it in the phone's "
          'settings to see the weather where you are.',
        ),
        findsOneWidget,
      );
      expect(find.text('Open settings'), findsOneWidget);
    });

    testWidgets('with no default, opens the sheet to add places', (
      tester,
    ) async {
      when(
        () => weather.summary(
          lat: any(named: 'lat'),
          lng: any(named: 'lng'),
        ),
      ).thenAnswer((_) async => testWeather(withDefault: false));
      await openHome(tester);
      await tap(tester, find.byTooltip('Add locations'));
      expect(find.text('Market stall'), findsOneWidget);
    });
  });
}
