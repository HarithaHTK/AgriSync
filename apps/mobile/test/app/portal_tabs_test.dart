import 'package:agrisync/app/app.dart';
import 'package:agrisync/app/router.dart';
import 'package:agrisync/app/splash_screen.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/market/data/market_repository.dart';
import 'package:agrisync/features/offers/data/offers_repository.dart';
import 'package:agrisync/features/orders/data/orders_repository.dart';
import 'package:agrisync/features/requests/data/requests_repository.dart';
import 'package:agrisync/features/stock/data/stock_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';

import '../helpers/auth_fakes.dart';
import '../helpers/market_fakes.dart';
import '../helpers/offer_fakes.dart';
import '../helpers/order_fakes.dart';
import '../helpers/pump.dart';
import '../helpers/stock_fakes.dart';

/// Market, Orders and My stocks have the same tabs as on the web portal, so
/// people who use both find things in the same place.
void main() {
  late MockMarketRepository market;
  late MockRequestsRepository requests;
  late MockOrdersRepository orders;
  late MockStockRepository stock;
  late MockOffersRepository offers;

  setUp(() {
    market = MockMarketRepository();
    requests = MockRequestsRepository();
    orders = MockOrdersRepository();
    stock = MockStockRepository();
    offers = MockOffersRepository();
    when(market.insights).thenAnswer((_) async => testInsights());
    when(market.openNeeds).thenAnswer((_) async => []);
    when(market.openOffers).thenAnswer((_) async => []);
    when(requests.supplyRequests).thenAnswer((_) async => []);
    when(requests.offerRequests).thenAnswer((_) async => []);
    when(orders.list).thenAnswer((_) async => []);
    when(stock.lots).thenAnswer((_) async => []);
    when(() => stock.lots(used: true)).thenAnswer((_) async => []);
    when(stock.incoming).thenAnswer((_) async => []);
    when(stock.deliveries).thenAnswer((_) async => []);
    when(stock.allocations).thenAnswer((_) async => []);
    when(stock.waste).thenAnswer((_) async => []);
    when(offers.mine).thenAnswer((_) async => []);
  });

  late ProviderContainer container;

  Future<void> openApp(WidgetTester tester, Role role) async {
    final auth = MockAuthRepository();
    when(auth.me).thenAnswer((_) async => testUser(role: role));
    tester.useSmallPhone();
    await tester.pumpWidget(
      ProviderScope(
        retry: (count, error) => null,
        overrides: [
          keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
          authRepositoryProvider.overrideWithValue(auth),
          marketRepositoryProvider.overrideWithValue(market),
          requestsRepositoryProvider.overrideWithValue(requests),
          ordersRepositoryProvider.overrideWithValue(orders),
          stockRepositoryProvider.overrideWithValue(stock),
          offersRepositoryProvider.overrideWithValue(offers),
        ],
        child: const AgriSyncApp(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.pump(splashDuration);
    await tester.pumpAndSettle();
    container = ProviderScope.containerOf(
      tester.element(find.byType(AgriSyncApp)),
    );
  }

  Future<void> tap(WidgetTester tester, Finder finder) async {
    await tester.ensureVisible(finder);
    await tester.pumpAndSettle();
    await tester.tap(finder);
    await tester.pumpAndSettle();
  }

  /// Opens a destination, under More if it isn't a tab.
  Future<void> open(WidgetTester tester, String name) async {
    final tab = find.descendant(
      of: find.byType(NavigationBar),
      matching: find.text(name),
    );
    if (tab.evaluate().isEmpty) {
      await tap(tester, find.text('More'));
    }
    await tap(tester, find.text(name).last);
  }

  /// A tab, not a chip or row with the same words.
  Finder tab(String name) => find.widgetWithText(Tab, name);

  List<String?> tabs(WidgetTester tester) => [
    for (final tab in tester.widgetList<Tab>(find.byType(Tab))) tab.text,
  ];

  group('Market', () {
    testWidgets('has the web portal tabs, and opens on Products', (
      tester,
    ) async {
      await openApp(tester, Role.seller);
      await open(tester, 'Market');
      expect(tabs(tester), [
        'Products',
        'Demands & orders',
        'Stocks',
        'Produced',
      ]);
      expect(find.text('Nothing is on the market yet.'), findsOneWidget);
    });

    testWidgets('Products lists what is short first, in plain words', (
      tester,
    ) async {
      when(market.insights).thenAnswer(
        (_) async => testInsights(
          products: [
            testProductInsight(
              product: 'Beans',
              status: 'NO_DEMAND',
              needed: 0,
              balance: 50,
            ),
            testProductInsight(),
          ],
        ),
      );
      await openApp(tester, Role.seller);
      await open(tester, 'Market');
      expect(
        tester.getTopLeft(find.text('Tomatoes')).dy,
        lessThan(tester.getTopLeft(find.text('Beans')).dy),
      );
      expect(find.text('Short'), findsOneWidget);
      expect(find.text('Short by 120 kg'), findsOneWidget);
      expect(
        find.text('Wanted 200 kg · For sale 50 kg · Coming 30 kg'),
        findsOneWidget,
      );
      expect(find.text('Supply only'), findsOneWidget);
      expect(find.text('Nobody asking yet'), findsOneWidget);
    });

    testWidgets('a product opens what is wanted of it', (tester) async {
      when(
        market.insights,
      ).thenAnswer((_) async => testInsights(products: [testProductInsight()]));
      when(market.openNeeds).thenAnswer(
        (_) async => [testNeed(), testNeed(id: 'post-2', product: 'Leeks')],
      );
      await openApp(tester, Role.supplier);
      await open(tester, 'Market');
      await tap(tester, find.text('Tomatoes'));
      expect(find.text('Leeks'), findsNothing);
      expect(find.text('Tomatoes'), findsWidgets);
      expect(find.text('80 kg still needed'), findsOneWidget);
    });

    testWidgets('Stocks has buyers\' and sellers\' offers, Produced '
        'suppliers\'', (tester) async {
      when(market.openOffers).thenAnswer(
        (_) async => [
          testOffer(product: 'Carrots', posterRole: 'SELLER'),
          testOffer(id: 'offer-2', product: 'Leeks', posterRole: 'BUYER'),
          testOffer(id: 'offer-3'),
        ],
      );
      await openApp(tester, Role.buyer);
      await open(tester, 'Market');
      await tap(tester, tab('Stocks'));
      expect(find.text('Carrots'), findsOneWidget);
      expect(find.text('Leeks'), findsOneWidget);
      expect(find.text('Tomatoes'), findsNothing);
      await tap(tester, tab('Produced'));
      expect(find.text('Tomatoes'), findsOneWidget);
      expect(find.text('Carrots'), findsNothing);
    });
  });

  group('Orders', () {
    testWidgets('a seller has To fill and Placed by me', (tester) async {
      when(requests.offerRequests).thenAnswer(
        (_) async => [
          testOfferRequest(status: 'ACCEPTED'),
          testOfferRequest(
            id: 'offer-request-2',
            status: 'ACCEPTED',
            product: 'Leeks',
            stockOfferId: 'offer-9',
          ),
          testOfferRequest(
            id: 'offer-request-3',
            status: 'ACCEPTED',
            product: 'Beans',
            purpose: 'ORDER',
            pieceStatus: 'CONFIRMED',
          ),
          testOfferRequest(id: 'offer-request-4', product: 'Onions'),
        ],
      );
      await openApp(tester, Role.seller);
      await open(tester, 'Orders');
      expect(tabs(tester), ['To fill', 'Placed by me']);
      await tap(tester, tab('Placed by me'));
      expect(find.text('Bought for stock'), findsOneWidget);
      expect(find.text('Listed in My stocks'), findsOneWidget);
      expect(find.text('Confirmed'), findsOneWidget);
      // Only what was accepted.
      expect(find.text('Onions'), findsNothing);
      expect(find.text('From Kamala Silva, on Tue, 5 Mar 2030'), findsWidgets);
    });

    testWidgets('a buyer has one list', (tester) async {
      await openApp(tester, Role.buyer);
      await open(tester, 'Orders');
      expect(find.byType(Tab), findsNothing);
    });
  });

  group('My stocks', () {
    testWidgets('a buyer has the web portal tabs, and opens on In stock', (
      tester,
    ) async {
      await openApp(tester, Role.buyer);
      await open(tester, 'My stocks');
      expect(tabs(tester), [
        'Allocate',
        'Released',
        'In stock',
        'Extra',
        'Incoming',
        'Waste',
        'On market',
      ]);
      expect(
        find.text('No stock yet. Stock you harvest or receive appears here.'),
        findsOneWidget,
      );
    });

    for (final role in [Role.seller, Role.supplier]) {
      testWidgets('a ${role.toJson().toLowerCase()} has the web portal tabs', (
        tester,
      ) async {
        await openApp(tester, role);
        await open(tester, 'My stocks');
        expect(tabs(tester), [
          'In stock',
          'Incoming',
          'Outgoing',
          'Released',
          'Waste',
          'On market',
        ]);
      });
    }

    testWidgets('Allocate points to the web portal', (tester) async {
      await openApp(tester, Role.buyer);
      await open(tester, 'My stocks');
      await tap(tester, tab('Allocate'));
      expect(
        find.text(
          "Allocating stock to your needs isn't in the app yet. Use the web "
          'portal for now.',
        ),
        findsOneWidget,
      );
    });

    testWidgets('Released lists what went to a need', (tester) async {
      when(stock.allocations).thenAnswer(
        (_) async => [
          StockAllocation.fromJson({
            'id': 'release-1',
            'code': 'REL-0001',
            'productId': null,
            'product': 'Tomatoes',
            'category': null,
            'unit': 'kg',
            'requested': 40,
            'covered': 30,
            'shortfall': 10,
            'reason': null,
            'neededOn': '2030-03-08',
            'cancelledAt': '2030-03-07T04:00:00.000Z',
            'cancelReason': null,
            'releasedAt': '2030-03-06T04:00:00.000Z',
            'lines': <Object>[],
          }),
        ],
      );
      await openApp(tester, Role.buyer);
      await open(tester, 'My stocks');
      await tap(tester, tab('Released'));
      expect(find.text('30 kg released'), findsOneWidget);
      expect(find.text('REL-0001 · for Fri, 8 Mar 2030'), findsOneWidget);
      expect(find.text('Cancelled'), findsOneWidget);
    });

    testWidgets('Extra has the extra lots and those past best-before', (
      tester,
    ) async {
      when(stock.lots).thenAnswer(
        (_) async => [
          testLot(product: 'Tomatoes'),
          testLot(id: 'lot-2', product: 'Leeks', state: 'EXTRA'),
          testLot(id: 'lot-3', product: 'Beans', state: 'EXPIRED'),
        ],
      );
      await openApp(tester, Role.buyer);
      await open(tester, 'My stocks');
      await tap(tester, tab('Extra'));
      expect(find.text('Leeks'), findsOneWidget);
      expect(find.text('Beans'), findsOneWidget);
      expect(find.text('Tomatoes'), findsNothing);
    });

    testWidgets('Waste lists what was thrown away, and why', (tester) async {
      when(stock.waste).thenAnswer(
        (_) async => [
          WasteRecord.fromJson({
            'id': 'waste-1',
            'wastedAt': '2030-03-07T04:00:00.000Z',
            'quantity': 5,
            'reason': 'Bruised',
            'lotId': 'lot-1',
            'lotCode': 'LOT-2030-0001',
            'product': 'Tomatoes',
            'category': null,
            'unit': 'kg',
            'supplierName': 'Sunil Perera',
            'stockedAt': '2030-03-05',
            'quality': 'POOR',
            'bestBefore': null,
          }),
        ],
      );
      await openApp(tester, Role.seller);
      await open(tester, 'My stocks');
      await tap(tester, tab('Waste'));
      expect(find.text('5 kg in LOT-2030-0001'), findsOneWidget);
      expect(find.text('Wasted on Thu, 7 Mar 2030'), findsOneWidget);
      expect(find.text('Bruised'), findsOneWidget);
    });

    testWidgets('Outgoing has open orders, Released delivered ones', (
      tester,
    ) async {
      when(orders.list).thenAnswer(
        (_) async => [
          testOrder(),
          testOrder(id: 'order-2', product: 'Leeks', status: 'DELIVERED'),
        ],
      );
      await openApp(tester, Role.seller);
      await open(tester, 'My stocks');
      await tap(tester, tab('Outgoing'));
      expect(find.text('Tomatoes'), findsOneWidget);
      expect(find.text('Leeks'), findsNothing);
      await tap(tester, tab('Released'));
      expect(find.text('Leeks'), findsOneWidget);
      expect(find.text('Tomatoes'), findsNothing);
    });

    testWidgets('On market lists your offers, where My offers used to', (
      tester,
    ) async {
      when(offers.mine).thenAnswer((_) async => [testOffer()]);
      await openApp(tester, Role.seller);
      container.read(routerProvider).go('/offers');
      await tester.pumpAndSettle();
      expect(find.text('Tomatoes'), findsOneWidget);
      expect(
        DefaultTabController.of(tester.element(tab('On market'))).index,
        5,
      );
    });
  });
}
