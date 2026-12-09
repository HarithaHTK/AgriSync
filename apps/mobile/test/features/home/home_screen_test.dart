import 'dart:async';

import 'package:agrisync/app/app.dart';
import 'package:agrisync/app/splash_screen.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/home/data/home_repository.dart';
import 'package:agrisync/features/market/data/market_repository.dart';
import 'package:agrisync/features/orders/data/orders_repository.dart';
import 'package:agrisync/features/produce_plans/data/produce_plans_repository.dart';
import 'package:agrisync/features/requests/data/requests_repository.dart';
import 'package:agrisync/features/stock/data/stock_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/assistant_fakes.dart';
import '../../helpers/auth_fakes.dart';
import '../../helpers/home_fakes.dart';
import '../../helpers/insights_fakes.dart';
import '../../helpers/market_fakes.dart';
import '../../helpers/notification_fakes.dart';
import '../../helpers/order_fakes.dart';
import '../../helpers/produce_fakes.dart';
import '../../helpers/pump.dart';
import '../../helpers/stock_fakes.dart';

const _offline = AppFailure(FailureKind.connection);
const _offlineText =
    "Can't reach the server. Check your connection and try again.";
const _nothing = 'Nothing needs you right now.';

void main() {
  late MockHomeRepository home;

  setUp(() {
    home = MockHomeRepository();
    when(home.summary).thenAnswer((_) async => testHome());
  });

  /// One thing of each kind, each with its own product, and the same things in
  /// the lists their screens read.
  void somethingOfEach() => when(home.summary).thenAnswer(
    (_) async => testHome(
      alerts: [testAlert(severity: 'SEVERE', river: 'Kelani Ganga')],
      atRisk: [testOrder(id: 'b', product: 'Beans', planRisk: 'FAILED')],
      deals: [testOfferRequest(planRisk: 'SHORTFALL')],
      requests: [HomeRequest(supplyRequest: testRequest())],
      due: [testOrder(product: 'Leeks')],
      harvests: [HomeHarvest(plan: testPlan(product: 'Radish'), overdue: true)],
      lots: [testLot(product: 'Pumpkin', state: 'AWAITING_INSPECTION')],
      needs: [testShortage()],
    ),
  );

  List<Override> lists() {
    final orders = MockOrdersRepository();
    when(orders.list).thenAnswer(
      (_) async => [
        testOrder(product: 'Leeks'),
        testOrder(id: 'b', product: 'Beans', planRisk: 'FAILED'),
      ],
    );
    final requests = MockRequestsRepository();
    when(requests.offerRequests)
        .thenAnswer((_) async => [testOfferRequest(planRisk: 'SHORTFALL')]);
    when(requests.supplyRequests).thenAnswer((_) async => []);
    when(requests.receivedSupplyRequests)
        .thenAnswer((_) async => [testRequest()]);
    when(requests.receivedOfferRequests).thenAnswer((_) async => []);
    final stock = MockStockRepository();
    when(stock.lots).thenAnswer(
      (_) async => [testLot(product: 'Pumpkin', state: 'AWAITING_INSPECTION')],
    );
    final produce = MockProducePlansRepository();
    when(produce.list).thenAnswer((_) async => [testPlan(product: 'Radish')]);
    final market = MockMarketRepository();
    when(market.openNeeds).thenAnswer(
      (_) async => [
        testNeed(product: 'Okra'),
        testNeed(id: 'post-2', product: 'Mangoes'),
      ],
    );
    return [
      ordersRepositoryProvider.overrideWithValue(orders),
      requestsRepositoryProvider.overrideWithValue(requests),
      stockRepositoryProvider.overrideWithValue(stock),
      producePlansRepositoryProvider.overrideWithValue(produce),
      marketRepositoryProvider.overrideWithValue(market),
    ];
  }

  Future<void> openHome(
    WidgetTester tester, {
    Role role = Role.supplier,
    double textScale = 1,
    bool settle = true,
  }) async {
    final auth = MockAuthRepository();
    when(auth.me).thenAnswer((_) async => testUser(role: role));
    tester.useSmallPhone(textScale: textScale);
    await tester.pumpWidget(
      ProviderScope(
        retry: (count, error) => null,
        overrides: [
          keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
          authRepositoryProvider.overrideWithValue(auth),
          homeRepositoryProvider.overrideWithValue(home),
          noAssistant(),
          noNotifications(),
          noCharts(),
          ...noWeather(),
          ...lists(),
        ],
        child: const AgriSyncApp(),
      ),
    );
    await tester.pump();
    await tester.pump(splashDuration);
    if (settle) {
      await tester.pumpAndSettle();
    } else {
      await tester.pump(const Duration(seconds: 1));
    }
  }

  Future<void> reveal(WidgetTester tester, Finder finder) async {
    await tester.scrollUntilVisible(
      finder,
      100,
      scrollable: find
          .descendant(
            of: find.byType(ListView).last,
            matching: find.byType(Scrollable),
          )
          .first,
    );
    await tester.pumpAndSettle();
    await tester.ensureVisible(finder);
    await tester.pumpAndSettle();
  }

  Future<void> tapTab(WidgetTester tester, String label) async {
    await tester.tap(
      find.descendant(
        of: find.byType(NavigationBar),
        matching: find.text(label),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('loading', (tester) async {
    final answer = Completer<HomeSummary>();
    when(home.summary).thenAnswer((_) => answer.future);
    await openHome(tester, settle: false);
    expect(find.byType(LoadingRows), findsOneWidget);
    answer.complete(testHome());
  });

  testWidgets('with nothing to do, it says so', (tester) async {
    await openHome(tester);
    expect(find.text(_nothing), findsOneWidget);
  });

  testWidgets('lists what needs doing, by kind', (tester) async {
    somethingOfEach();
    await openHome(tester);
    for (final text in [
      'Weather warnings',
      'Home farm',
      'Severe flood risk',
      'Orders at risk',
      'Beans',
      'Purchases at risk',
      'Requests to answer',
      'Orders to deliver',
      'Leeks',
      'Harvests coming up',
      'Radish',
      'Overdue',
      'Stock to look at',
      'Pumpkin',
      'Needed on the market',
      'Okra',
    ]) {
      await reveal(tester, find.text(text));
    }
    expect(find.text(_nothing), findsNothing);
  });

  testWidgets('warnings say what, where and when', (tester) async {
    when(home.summary).thenAnswer(
      (_) async => testHome(
        alerts: [
          testAlert(severity: 'ABOVE_NORMAL', river: 'Kelani Ganga'),
          testAlert(severity: 'EXTREME', place: 'Shop'),
          testAlert(kind: 'HEAVY_RAIN', place: 'Store', rainMm: 79.6),
          testAlert(kind: 'CYCLONE', place: 'Harbour'),
        ],
      ),
    );
    await openHome(tester);
    for (final text in [
      'River above normal',
      'Kelani Ganga, from Mon, 4 Mar 2030',
      'Extreme flood risk',
      'Heavy rain',
      '80 mm expected, Mon, 4 Mar 2030',
      // A kind this version doesn't know.
      'Warning',
    ]) {
      await reveal(tester, find.text(text));
    }
  });

  testWidgets('error, then a retry', (tester) async {
    when(home.summary).thenThrow(_offline);
    await openHome(tester);
    expect(find.text(_offlineText), findsOneWidget);

    when(home.summary).thenAnswer((_) async => testHome());
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text(_nothing), findsOneWidget);
  });

  testWidgets('a failed refresh keeps the rows, with the reason', (
    tester,
  ) async {
    when(home.summary)
        .thenAnswer((_) async => testHome(due: [testOrder(product: 'Leeks')]));
    await openHome(tester);
    when(home.summary).thenThrow(_offline);
    await tapTab(tester, 'Home');
    expect(find.text(_offlineText), findsOneWidget);
    expect(find.text('Leeks'), findsOneWidget);
  });

  testWidgets('a failed refresh is never read as nothing to do', (
    tester,
  ) async {
    await openHome(tester);
    when(home.summary).thenThrow(_offline);
    await tapTab(tester, 'Home');
    expect(find.text(_offlineText), findsOneWidget);
    expect(find.text(_nothing), findsNothing);
  });

  testWidgets('a long section links to the whole list', (tester) async {
    when(home.summary).thenAnswer(
      (_) async => testHome(
        due: [testOrder(product: 'Leeks')],
        lots: [testLot(product: 'Pumpkin')],
        totals: {'due': 5},
      ),
    );
    await openHome(tester);
    expect(find.text('All stock'), findsNothing);
    await reveal(tester, find.text('All orders'));
    await tester.tap(find.text('All orders'));
    await tester.pumpAndSettle();
    expect(find.widgetWithText(AppBar, 'Orders'), findsOneWidget);
  });

  testWidgets('coming back to the tab asks again', (tester) async {
    await openHome(tester);
    await tapTab(tester, 'More');
    when(home.summary)
        .thenAnswer((_) async => testHome(due: [testOrder(product: 'Leeks')]));
    await tapTab(tester, 'Home');
    expect(find.text('Leeks'), findsOneWidget);
  });

  testWidgets('coming back from a row asks again', (tester) async {
    when(home.summary)
        .thenAnswer((_) async => testHome(due: [testOrder(product: 'Leeks')]));
    await openHome(tester);
    await tester.tap(find.text('Leeks'));
    await tester.pumpAndSettle();
    when(home.summary).thenAnswer((_) async => testHome());
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.text(_nothing), findsOneWidget);
  });

  testWidgets('a need opens the market on that product', (tester) async {
    when(home.summary)
        .thenAnswer((_) async => testHome(needs: [testShortage()]));
    await openHome(tester);
    await tester.tap(find.text('Okra'));
    await tester.pumpAndSettle();
    expect(find.widgetWithText(AppBar, 'Market'), findsOneWidget);
    expect(find.text('Mangoes'), findsNothing);
    await tester.tap(find.byTooltip('Clear search'));
    await tester.pumpAndSettle();
    expect(find.text('Mangoes'), findsOneWidget);
  });

  // Rows lead to other tabs, which differ by role.
  // In the order they are on the screen.
  Map<String, String> opens(Role role) => {
    'Beans': 'Order',
    'Carrots': 'Request',
    'Jane Farmer offers': 'Request',
    'Leeks': 'Order',
    if (role == Role.supplier) 'Radish': 'Crop',
    'Pumpkin': 'Stock lot',
    'Okra': 'Market',
  };
  for (final role in [Role.supplier, Role.seller, Role.buyer]) {
    testWidgets('every row opens and comes back for a ${role.toJson()}', (
      tester,
    ) async {
      somethingOfEach();
      await openHome(tester, role: role);
      for (final MapEntry(key: product, value: title) in opens(role).entries) {
        final row = find.textContaining(product);
        await reveal(tester, row);
        await tester.tap(row);
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull, reason: product);
        expect(
          find.widgetWithText(AppBar, title),
          findsOneWidget,
          reason: product,
        );
        await tester.binding.handlePopRoute();
        await tester.pumpAndSettle();
        expect(
          find.widgetWithText(AppBar, 'Home'),
          findsOneWidget,
          reason: 'back from $product',
        );
      }
      // Tabs still work after crossing between them.
      await tapTab(tester, 'More');
      await tapTab(tester, 'Home');
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('fits at 200% text', (tester) async {
    somethingOfEach();
    await openHome(tester, textScale: 2);
    await reveal(tester, find.text('Okra'));
    expect(tester.takeException(), isNull);
  });
}
