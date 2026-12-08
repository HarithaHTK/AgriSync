import 'dart:async';

import 'package:agrisync/app/app.dart';
import 'package:agrisync/app/splash_screen.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/orders/data/orders_repository.dart';
import 'package:agrisync/features/requests/data/requests_repository.dart';
import 'package:agrisync/features/stock/data/stock_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/market_fakes.dart';
import '../../helpers/order_fakes.dart';
import '../../helpers/pump.dart';
import '../../helpers/stock_fakes.dart';

const _offline = AppFailure(FailureKind.connection);
const _offlineText =
    "Can't reach the server. Check your connection and try again.";
const _nothing = 'Nothing needs you right now.';

void main() {
  late MockOrdersRepository orders;
  late MockRequestsRepository requests;
  late MockStockRepository stock;

  setUp(() {
    orders = MockOrdersRepository();
    when(orders.list).thenAnswer((_) async => []);
    requests = MockRequestsRepository();
    when(requests.offerRequests).thenAnswer((_) async => []);
    when(requests.supplyRequests).thenAnswer((_) async => []);
    when(requests.receivedSupplyRequests).thenAnswer((_) async => []);
    when(requests.receivedOfferRequests).thenAnswer((_) async => []);
    stock = MockStockRepository();
    when(stock.lots).thenAnswer((_) async => []);
  });

  /// One thing of each kind, each with its own product.
  void somethingOfEach() {
    when(orders.list).thenAnswer(
      (_) async => [
        testOrder(product: 'Leeks'),
        testOrder(id: 'b', product: 'Beans', planRisk: 'FAILED'),
      ],
    );
    when(requests.receivedSupplyRequests)
        .thenAnswer((_) async => [testRequest()]);
    when(requests.offerRequests)
        .thenAnswer((_) async => [testOfferRequest(planRisk: 'SHORTFALL')]);
    when(stock.lots).thenAnswer(
      (_) async => [testLot(product: 'Pumpkin', state: 'AWAITING_INSPECTION')],
    );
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
          ordersRepositoryProvider.overrideWithValue(orders),
          requestsRepositoryProvider.overrideWithValue(requests),
          stockRepositoryProvider.overrideWithValue(stock),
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
    final answer = Completer<List<SellerOrder>>();
    when(orders.list).thenAnswer((_) => answer.future);
    await openHome(tester, settle: false);
    expect(find.byType(LoadingRows), findsOneWidget);
    answer.complete([]);
  });

  testWidgets('with nothing to do, it says so', (tester) async {
    await openHome(tester);
    expect(find.text(_nothing), findsOneWidget);
  });

  testWidgets('lists what needs doing, by kind', (tester) async {
    somethingOfEach();
    await openHome(tester);
    for (final text in [
      'Orders at risk',
      'Beans',
      'Purchases at risk',
      'Requests to answer',
      'Orders to deliver',
      'Leeks',
      'Stock to look at',
      'Pumpkin',
    ]) {
      await reveal(tester, find.text(text));
    }
    expect(find.text(_nothing), findsNothing);
  });

  testWidgets('error, then a retry', (tester) async {
    when(orders.list).thenThrow(_offline);
    when(requests.offerRequests).thenThrow(_offline);
    when(requests.receivedSupplyRequests).thenThrow(_offline);
    when(stock.lots).thenThrow(_offline);
    await openHome(tester);
    expect(find.text(_offlineText), findsOneWidget);

    when(orders.list).thenAnswer((_) async => []);
    when(requests.offerRequests).thenAnswer((_) async => []);
    when(requests.receivedSupplyRequests).thenAnswer((_) async => []);
    when(stock.lots).thenAnswer((_) async => []);
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text(_nothing), findsOneWidget);
  });

  testWidgets('a part that failed is never read as nothing to do', (
    tester,
  ) async {
    when(stock.lots).thenThrow(_offline);
    await openHome(tester);
    expect(find.text(_offlineText), findsOneWidget);
    expect(find.text(_nothing), findsNothing);
  });

  testWidgets('a long section links to the whole list', (tester) async {
    when(orders.list).thenAnswer(
      (_) async => [
        for (var i = 0; i < 5; i++) testOrder(id: '$i', product: 'Crop $i'),
      ],
    );
    await openHome(tester);
    await reveal(tester, find.text('All orders'));
    expect(find.text('Crop 3'), findsNothing);
  });

  testWidgets('coming back to the tab asks again', (tester) async {
    await openHome(tester);
    await tapTab(tester, 'More');
    when(orders.list).thenAnswer((_) async => [testOrder(product: 'Leeks')]);
    await tapTab(tester, 'Home');
    expect(find.text('Leeks'), findsOneWidget);
  });

  // Rows lead to other tabs, which differ by role.
  const opens = {
    'Beans': 'Orders',
    'Carrots': 'My requests',
    'Leeks': 'Orders',
    'Jane Farmer offers': 'Requests received',
    'Pumpkin': 'My stocks',
  };
  for (final role in [Role.supplier, Role.seller, Role.buyer]) {
    testWidgets('every row opens and comes back for a ${role.toJson()}', (
      tester,
    ) async {
      somethingOfEach();
      await openHome(tester, role: role);
      for (final MapEntry(key: product, value: title) in opens.entries) {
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
    await reveal(tester, find.text('Pumpkin'));
    expect(tester.takeException(), isNull);
  });
}
