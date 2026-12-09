import 'dart:async';

import 'package:agrisync/app/app.dart';
import 'package:agrisync/app/splash_screen.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/demands/data/demands_repository.dart';
import 'package:agrisync/features/market/data/market_repository.dart';
import 'package:agrisync/features/orders/data/orders_repository.dart';
import 'package:agrisync/features/requests/data/requests_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/demand_fakes.dart';
import '../../helpers/market_fakes.dart';
import '../../helpers/offer_fakes.dart';
import '../../helpers/order_fakes.dart';
import '../../helpers/pump.dart';

const _offline = AppFailure(FailureKind.connection);
const _offlineText =
    "Can't reach the server. Check your connection and try again.";

void main() {
  late MockMarketRepository market;
  late MockOrdersRepository orders;
  late MockRequestsRepository requests;
  late MockDemandsRepository demands;

  setUpAll(
    () => registerFallbackValue(
      const SendOfferRequestRequest(offerId: '', quantity: 0, date: ''),
    ),
  );

  setUp(() {
    market = MockMarketRepository();
    orders = MockOrdersRepository();
    requests = MockRequestsRepository();
    demands = MockDemandsRepository();
    when(demands.list).thenAnswer((_) async => [testDemand()]);
    when(market.openNeeds).thenAnswer((_) async => []);
    when(market.openOffers).thenAnswer((_) async => [testOffer()]);
    when(market.insights).thenAnswer((_) async => testInsights());
    when(orders.list).thenAnswer((_) async => [testOrder()]);
    when(requests.supplyRequests).thenAnswer((_) async => []);
    when(requests.offerRequests).thenAnswer((_) async => []);
    when(() => market.requestProduce(any())).thenAnswer((_) async {});
  });

  Future<void> tap(WidgetTester tester, Finder finder) async {
    await tester.ensureVisible(finder);
    await tester.pumpAndSettle();
    await tester.tap(finder);
    await tester.pumpAndSettle();
  }

  /// The whole app, signed in and on the market's Produced tab.
  Future<void> openProduce(
    WidgetTester tester, {
    Role role = Role.seller,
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
          marketRepositoryProvider.overrideWithValue(market),
          ordersRepositoryProvider.overrideWithValue(orders),
          requestsRepositoryProvider.overrideWithValue(requests),
          demandsRepositoryProvider.overrideWithValue(demands),
        ],
        child: const AgriSyncApp(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.pump(splashDuration);
    await tester.pumpAndSettle();
    await tap(tester, find.text('Market'));
    if (settle) {
      await tap(tester, find.text('Produced'));
    } else {
      await tester.ensureVisible(find.text('Produced'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Produced'));
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
    }
  }

  final requestButton = find.widgetWithText(FilledButton, 'Request produce');
  final sendButton = find.widgetWithText(FilledButton, 'Send request');

  Future<void> openForm(
    WidgetTester tester, {
    Role role = Role.seller,
    double textScale = 1,
  }) async {
    await openProduce(tester, role: role, textScale: textScale);
    await tap(tester, find.text('Tomatoes'));
    await tap(tester, requestButton);
  }

  SendOfferRequestRequest sent() =>
      verify(() => market.requestProduce(captureAny())).captured.single
          as SendOfferRequestRequest;

  String quantity(WidgetTester tester) =>
      tester.widget<TextField>(find.byType(TextField).first).controller!.text;

  group('list', () {
    testWidgets('loading', (tester) async {
      final answer = Completer<List<ProduceOffer>>();
      when(market.openOffers).thenAnswer((_) => answer.future);
      await openProduce(tester, settle: false);
      expect(find.byType(LoadingRows), findsOneWidget);
      answer.complete([]);
    });

    testWidgets('shows what is for sale, by whom and when', (tester) async {
      await openProduce(tester);
      expect(find.text('Tomatoes'), findsOneWidget);
      expect(find.text('300 kg available at Rs. 90.00 per kg'), findsOneWidget);
      expect(find.text('Jane Farmer, available now'), findsOneWidget);
    });

    testWidgets('says when a crop is not harvested yet', (tester) async {
      when(market.openOffers)
          .thenAnswer((_) async => [testOffer(planStatus: 'GROWING')]);
      await openProduce(tester);
      expect(
        find.text('Jane Farmer, harvest from Mon, 4 Mar 2030'),
        findsOneWidget,
      );
    });

    testWidgets('empty', (tester) async {
      when(market.openOffers).thenAnswer((_) async => []);
      await openProduce(tester);
      expect(
        find.text('No produce is on sale right now. New offers appear here.'),
        findsOneWidget,
      );
    });

    testWidgets('error, then retry', (tester) async {
      when(market.openOffers).thenThrow(_offline);
      await openProduce(tester);
      expect(find.text(_offlineText), findsOneWidget);

      when(market.openOffers).thenAnswer((_) async => [testOffer()]);
      await tap(tester, find.text('Try again'));
      expect(find.text('Tomatoes'), findsOneWidget);
    });

    testWidgets('searches by product', (tester) async {
      await openProduce(tester);
      await tester.enterText(find.byType(TextField), 'rice');
      await tester.pumpAndSettle();
      expect(
        find.text('No produce matching "rice" is on sale right now.'),
        findsOneWidget,
      );
    });
  });

  group('offer', () {
    testWidgets('a buyer can request it too', (tester) async {
      await openProduce(tester, role: Role.buyer);
      await tap(tester, find.text('Tomatoes'));
      expect(find.text('Dambulla'), findsOneWidget);
      expect(requestButton, findsOneWidget);
    });

    testWidgets('shows your request awaiting review', (tester) async {
      when(requests.offerRequests)
          .thenAnswer((_) async => [testOfferRequest()]);
      await openProduce(tester);
      expect(find.text('Awaiting review'), findsOneWidget);
      await tap(tester, find.text('Tomatoes'));
      expect(find.text('Your requests'), findsOneWidget);
    });
  });

  group('request', () {
    testWidgets('loading your orders', (tester) async {
      final answer = Completer<List<SellerOrder>>();
      when(orders.list).thenAnswer((_) => answer.future);
      await openProduce(tester);
      await tap(tester, find.text('Tomatoes'));
      await tester.tap(requestButton);
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
      expect(find.byType(LoadingRows), findsOneWidget);
      expect(sendButton, findsNothing);
      answer.complete([]);
    });

    testWidgets('your orders fail to load, then retry', (tester) async {
      when(orders.list).thenThrow(_offline);
      await openForm(tester);
      expect(find.text(_offlineText), findsOneWidget);

      when(orders.list).thenAnswer((_) async => [testOrder()]);
      await tap(tester, find.text('Try again'));
      expect(sendButton, findsOneWidget);
    });

    testWidgets('goes to your order for the same product', (tester) async {
      await openForm(tester);
      expect(find.text('Tomatoes for Green Hotel'), findsOneWidget);
      expect(quantity(tester), '80');

      await tap(tester, sendButton);
      final request = sent();
      expect(request.orderId, 'order-1');
      expect(request.quantity, 80);
      expect(request.date, '2030-03-10');
      expect(find.text('Request sent'), findsOneWidget);
    });

    testWidgets('can be for your own stock instead', (tester) async {
      await openForm(tester);
      await tap(tester, find.text('My own stock'));
      expect(quantity(tester), '300');

      await tap(tester, sendButton);
      final request = sent();
      expect(request.orderId, isNull);
      expect(request.date, '2030-03-04');
    });

    testWidgets('starts on your stock when no order matches', (tester) async {
      when(orders.list).thenAnswer((_) async => [testOrder(product: 'Leeks')]);
      await openForm(tester);
      await tap(tester, sendButton);
      expect(sent().orderId, isNull);
    });

    testWidgets('has nothing to send when all are asked', (tester) async {
      when(orders.list).thenAnswer((_) async => []);
      when(requests.offerRequests)
          .thenAnswer((_) async => [testOfferRequest()]);
      await openForm(tester);
      expect(sendButton, findsNothing);
      expect(
        find.text('To change your request, withdraw it in My requests first.'),
        findsOneWidget,
      );
    });

    testWidgets('keeps the input when refused', (tester) async {
      when(() => market.requestProduce(any())).thenThrow(
        const AppFailure(
          FailureKind.invalid,
          serverMessages: ['This offer is closed.'],
        ),
      );
      await openForm(tester);
      await tester.enterText(find.byType(TextField).first, '12');
      await tap(tester, sendButton);
      expect(find.text('This offer is closed.'), findsOneWidget);
      expect(quantity(tester), '12');
    });

    testWidgets('fits at 200% text', (tester) async {
      await openForm(tester, textScale: 2);
      expect(tester.takeException(), isNull);
    });
  });

  group('request for a demand', () {
    Future<void> open(WidgetTester tester, {double textScale = 1}) =>
        openForm(tester, role: Role.buyer, textScale: textScale);

    testWidgets('loading your demands', (tester) async {
      final answer = Completer<List<Demand>>();
      when(demands.list).thenAnswer((_) => answer.future);
      await openProduce(tester, role: Role.buyer);
      await tap(tester, find.text('Tomatoes'));
      await tester.tap(requestButton);
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
      expect(find.byType(LoadingRows), findsOneWidget);
      expect(sendButton, findsNothing);
      answer.complete([]);
    });

    testWidgets('your demands fail to load, then retry', (tester) async {
      when(demands.list).thenThrow(_offline);
      await open(tester);
      expect(find.text(_offlineText), findsOneWidget);

      when(demands.list).thenAnswer((_) async => [testDemand()]);
      await tap(tester, find.text('Try again'));
      expect(sendButton, findsOneWidget);
    });

    testWidgets('goes to your demand for the same product', (tester) async {
      await open(tester);
      expect(find.text('Which demand is it for?'), findsOneWidget);
      expect(find.text('My own stock'), findsNothing);
      expect(quantity(tester), '60');

      await tap(tester, sendButton);
      final request = sent();
      expect(request.demandId, 'demand-1');
      expect(request.portionId, isNull);
      expect(request.orderId, isNull);
      expect(request.quantity, 60);
      expect(request.date, '2030-03-04');
      verifyNever(orders.list);
    });

    testWidgets('can be for a portion', (tester) async {
      when(demands.list).thenAnswer(
        (_) async => [
          testDemand(
            portions: [
              testPortion('first', '2030-03-05'),
              testPortion('second', '2030-03-08', committed: 20),
            ],
          ),
        ],
      );
      await open(tester);
      await tap(tester, find.textContaining('30 kg still needed'));
      await tap(tester, sendButton);
      final request = sent();
      expect(request.portionId, 'second');
      expect(request.quantity, 30);
      expect(request.date, '2030-03-08');
    });

    testWidgets('asks which, when none is for this product', (tester) async {
      when(demands.list)
          .thenAnswer((_) async => [testDemand(product: 'Leeks')]);
      await open(tester);
      await tap(tester, sendButton);
      expect(find.text('Choose which demand this is for.'), findsOneWidget);
      verifyNever(() => market.requestProduce(any()));

      await tap(tester, find.text('Leeks'));
      await tap(tester, sendButton);
      expect(sent().demandId, 'demand-1');
    });

    testWidgets('empty, with the way to add one', (tester) async {
      when(demands.list).thenAnswer((_) async => [testDemand(unit: 'bags')]);
      when(demands.products).thenAnswer((_) async => []);
      await open(tester);
      expect(
        find.text('You have no demand in kg that still needs supply.'),
        findsOneWidget,
      );
      expect(sendButton, findsNothing);

      await tap(tester, find.text('New demand'));
      expect(
        find.text(
          'You have no products yet. Add them on the web portal, then come '
          'back.',
        ),
        findsOneWidget,
      );
    });

    testWidgets('fits at 200% text', (tester) async {
      await open(tester, textScale: 2);
      expect(tester.takeException(), isNull);
    });
  });
}
