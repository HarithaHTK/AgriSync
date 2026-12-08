import 'package:agrisync/app/app.dart';
import 'package:agrisync/app/splash_screen.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/market/data/market_repository.dart';
import 'package:agrisync/features/orders/data/orders_repository.dart';
import 'package:agrisync/features/produce_plans/data/produce_plans_repository.dart';
import 'package:agrisync/features/requests/data/requests_repository.dart';
import 'package:agrisync/features/stock/data/stock_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';

import '../helpers/auth_fakes.dart';
import '../helpers/home_fakes.dart';
import '../helpers/market_fakes.dart';
import '../helpers/order_fakes.dart';
import '../helpers/produce_fakes.dart';
import '../helpers/pump.dart';
import '../helpers/stock_fakes.dart';

void main() {
  Future<void> signedInAs(
    WidgetTester tester,
    Role role, {
    double textScale = 1,
  }) async {
    final repository = MockAuthRepository();
    when(repository.me).thenAnswer((_) async => testUser(role: role));
    final market = MockMarketRepository();
    final requests = MockRequestsRepository();
    when(requests.offerRequests).thenAnswer((_) async => []);
    when(market.openNeeds).thenAnswer((_) async => []);
    when(requests.supplyRequests).thenAnswer((_) async => []);
    when(requests.receivedSupplyRequests).thenAnswer((_) async => []);
    when(requests.receivedOfferRequests).thenAnswer((_) async => []);
    final produce = MockProducePlansRepository();
    when(produce.list).thenAnswer((_) async => []);
    final stock = MockStockRepository();
    when(stock.lots).thenAnswer((_) async => []);
    final orders = MockOrdersRepository();
    when(orders.list).thenAnswer((_) async => []);
    tester.useSmallPhone(textScale: textScale);
    await tester.pumpWidget(
      ProviderScope(
        retry: (count, error) => null,
        overrides: [
          keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
          authRepositoryProvider.overrideWithValue(repository),
          marketRepositoryProvider.overrideWithValue(market),
          requestsRepositoryProvider.overrideWithValue(requests),
          producePlansRepositoryProvider.overrideWithValue(produce),
          stockRepositoryProvider.overrideWithValue(stock),
          ordersRepositoryProvider.overrideWithValue(orders),
          ...quietHome(),
        ],
        child: const AgriSyncApp(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.pump(splashDuration);
    await tester.pumpAndSettle();
  }

  List<String> tabs(WidgetTester tester) => [
    for (final destination
        in tester
            .widget<NavigationBar>(find.byType(NavigationBar))
            .destinations)
      (destination as NavigationDestination).label,
  ];

  final expected = {
    Role.supplier: (
      ['Home', 'Market', 'My produce', 'Orders', 'More'],
      [
        'Requests received',
        'My requests',
        'My offers',
        'My stocks',
        'Locations',
        'Profile',
      ],
    ),
    Role.seller: (
      ['Home', 'Market', 'Orders', 'My stocks', 'More'],
      ['Requests received', 'My requests', 'My offers', 'Locations', 'Profile'],
    ),
    Role.buyer: (
      ['Home', 'Market', 'Demands', 'My stocks', 'More'],
      [
        'Requests received',
        'My requests',
        'My offers',
        'Orders',
        'Locations',
        'Profile',
      ],
    ),
  };

  for (final MapEntry(key: role, value: (bar, more)) in expected.entries) {
    final name = role.toJson().toLowerCase();

    testWidgets('a $name has their tabs and More rows', (tester) async {
      await signedInAs(tester, role);
      expect(tabs(tester), bar);

      await tester.tap(find.text('More'));
      await tester.pumpAndSettle();
      for (final row in more) {
        await tester.scrollUntilVisible(
          find.text(row).last,
          100,
          scrollable: find.byType(Scrollable).last,
        );
        expect(
          find.ancestor(
            of: find.text(row).last,
            matching: find.byType(ListRow),
          ),
          findsOneWidget,
          reason: row,
        );
      }
      expect(find.text('Sign out'), findsNothing);
      expect(find.text('Widget gallery'), findsNothing);
    });

    testWidgets('every tab and row of a $name opens and comes back', (
      tester,
    ) async {
      await signedInAs(tester, role);
      for (final tab in bar.take(4)) {
        await tester.tap(
          find.descendant(
            of: find.byType(NavigationBar),
            matching: find.text(tab),
          ),
        );
        await tester.pumpAndSettle();
        expect(find.widgetWithText(AppBar, tab), findsOneWidget);
      }

      await tester.tap(find.text('More'));
      await tester.pumpAndSettle();
      for (final row in more) {
        await tester.ensureVisible(find.text(row).last);
        await tester.pumpAndSettle();
        await tester.tap(find.text(row).last);
        await tester.pumpAndSettle();
        expect(find.widgetWithText(AppBar, row), findsOneWidget);
        await tester.binding.handlePopRoute();
        await tester.pumpAndSettle();
        expect(find.byType(NavigationBar), findsOneWidget);
      }
    });
  }

  for (final role in expected.keys) {
    final name = role.toJson().toLowerCase();

    testWidgets("a $name's initials on Home open the profile", (tester) async {
      await signedInAs(tester, role);
      expect(find.text('JF'), findsOneWidget);
      await tester.tap(find.byTooltip('Profile'));
      await tester.pumpAndSettle();
      expect(find.widgetWithText(AppBar, 'Profile'), findsOneWidget);
      expect(find.text('JF'), findsOneWidget);
      expect(find.text('Sign out'), findsOneWidget);
    });
  }

  testWidgets('the sign-out sheet covers the tabs', (tester) async {
    await signedInAs(tester, Role.supplier);
    await tester.tap(find.byTooltip('Profile'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Sign out'));
    await tester.pumpAndSettle();

    // Under the sheet's barrier, so the tap closes the sheet and goes no
    // further.
    await tester.tapAt(const Offset(10, 10));
    await tester.pumpAndSettle();
    expect(find.text('Sign out?'), findsNothing);
    expect(find.widgetWithText(AppBar, 'Profile'), findsOneWidget);
  });

  testWidgets('an admin is sent to the web portal', (tester) async {
    await signedInAs(tester, Role.admin);
    expect(find.text('Admin work is done on the web portal.'), findsOneWidget);
    expect(find.text('Sign out'), findsOneWidget);
    expect(find.byType(NavigationBar), findsNothing);
  });

  testWidgets('a role this version does not know is treated the same', (
    tester,
  ) async {
    await signedInAs(tester, Role.fromJson('AUDITOR'));
    expect(find.byType(NavigationBar), findsNothing);
    expect(find.text('Sign out'), findsOneWidget);
  });

  testWidgets('the tabs fit at 200% text', (tester) async {
    await signedInAs(tester, Role.supplier, textScale: 2);
    await tester.tap(find.text('More'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });
}
