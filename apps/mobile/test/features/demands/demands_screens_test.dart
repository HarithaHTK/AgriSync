import 'dart:async';

import 'package:agrisync/app/app.dart';
import 'package:agrisync/app/splash_screen.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/demands/data/demands_repository.dart';
import 'package:agrisync/features/requests/data/requests_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/demand_fakes.dart';
import '../../helpers/market_fakes.dart';
import '../../helpers/pump.dart';

const _offline = AppFailure(FailureKind.connection);
const _offlineText =
    "Can't reach the server. Check your connection and try again.";

void main() {
  late MockDemandsRepository demands;

  setUpAll(() {
    registerFallbackValue(
      const CreateDemandRequest(
        productId: '',
        period: ConsumptionPeriod.daily,
        date: '',
        quantity: 0,
        unit: CreateDemandRequestUnit.kg,
        fulfillment: DemandFulfillment.atOnce,
      ),
    );
  });

  setUp(() {
    demands = MockDemandsRepository();
    when(demands.list).thenAnswer((_) async => [testDemand()]);
    when(demands.posts).thenAnswer((_) async => []);
    when(() => demands.supplies(any())).thenAnswer((_) async => []);
    when(demands.products).thenAnswer((_) async => [testProduct()]);
    when(() => demands.create(any()))
        .thenAnswer((_) async => testDemand(id: 'demand-2', product: 'Beans'));
    when(() => demands.publish(any(), any())).thenAnswer((_) async {});
  });

  void only(Demand demand) =>
      when(demands.list).thenAnswer((_) async => [demand]);

  Future<void> tap(WidgetTester tester, Finder finder) async {
    await tester.ensureVisible(finder);
    await tester.pumpAndSettle();
    await tester.tap(finder);
    await tester.pumpAndSettle();
  }

  /// Scrolls down to something further along the screen.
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
  }

  Finder button(String label) => find.widgetWithText(FilledButton, label);

  Future<void> openDemands(
    WidgetTester tester, {
    double textScale = 1,
    bool settle = true,
  }) async {
    final auth = MockAuthRepository();
    when(auth.me).thenAnswer((_) async => testUser(role: Role.buyer));
    final requests = MockRequestsRepository();
    when(requests.receivedSupplyRequests).thenAnswer((_) async => []);
    when(requests.receivedOfferRequests).thenAnswer((_) async => []);
    tester.useSmallPhone(textScale: textScale);
    await tester.pumpWidget(
      ProviderScope(
        retry: (count, error) => null,
        overrides: [
          keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
          authRepositoryProvider.overrideWithValue(auth),
          demandsRepositoryProvider.overrideWithValue(demands),
          requestsRepositoryProvider.overrideWithValue(requests),
        ],
        child: const AgriSyncApp(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.pump(splashDuration);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Demands'));
    if (settle) {
      await tester.pumpAndSettle();
    } else {
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
    }
  }

  Future<void> openDemand(WidgetTester tester, {double textScale = 1}) async {
    await openDemands(tester, textScale: textScale);
    await tap(tester, find.text('Tomatoes'));
  }

  Future<void> openNew(WidgetTester tester, {double textScale = 1}) async {
    await openDemands(tester, textScale: textScale);
    await tap(tester, button('New demand'));
  }

  group('list', () {
    testWidgets('loading', (tester) async {
      final answer = Completer<List<Demand>>();
      when(demands.list).thenAnswer((_) => answer.future);
      await openDemands(tester, settle: false);
      expect(find.byType(LoadingRows), findsOneWidget);
      answer.complete([]);
    });

    testWidgets('shows what is needed and how much is arranged', (
      tester,
    ) async {
      await openDemands(tester);
      expect(find.textContaining('100 kg, '), findsOneWidget);
      expect(find.text('40 kg of 100 kg arranged'), findsOneWidget);
      expect(find.text('Not supplied'), findsOneWidget);
    });

    testWidgets('empty, and a demand can still be added', (tester) async {
      when(demands.list).thenAnswer((_) async => []);
      await openDemands(tester);
      expect(find.textContaining('No demands yet.'), findsOneWidget);
      expect(button('New demand'), findsOneWidget);
    });

    testWidgets('error, then a retry', (tester) async {
      when(demands.list).thenAnswer((_) async => throw _offline);
      await openDemands(tester);
      expect(find.text(_offlineText), findsOneWidget);

      when(demands.list).thenAnswer((_) async => [testDemand()]);
      await tap(tester, find.text('Try again'));
      expect(find.text('Tomatoes'), findsOneWidget);
    });
  });

  group('demand', () {
    testWidgets('not on the market yet, then added', (tester) async {
      await openDemand(tester);
      expect(find.textContaining('Only you can see this.'), findsOneWidget);
      await tap(tester, button('Add to market'));
      // Sellers and other buyers are ticked, as on the server.
      when(demands.posts).thenAnswer((_) async => [testDemandPost()]);
      await tap(tester, button('Add to market').last);

      verify(
        () =>
            demands.publish('demand-1', [MarketRole.buyer, MarketRole.seller]),
      ).called(1);
      expect(find.text('Added to the market'), findsOneWidget);
      await reveal(tester, find.text('On the market, seen by: Sellers'));
      expect(find.text('On the market, seen by: Sellers'), findsOneWidget);
      expect(button('Add to market'), findsNothing);
    });

    testWidgets("shows the server's reason for refusing", (tester) async {
      when(() => demands.publish(any(), any())).thenAnswer(
        (_) async => throw const AppFailure(
          FailureKind.conflict,
          serverMessages: ['This demand is already on the market.'],
        ),
      );
      await openDemand(tester);
      await tap(tester, button('Add to market'));
      await tap(tester, button('Add to market').last);
      expect(
        find.text('This demand is already on the market.'),
        findsOneWidget,
      );
    });

    testWidgets('lists who is supplying', (tester) async {
      when(() => demands.supplies('demand-1'))
          .thenAnswer((_) async => [testSupply()]);
      await openDemand(tester);
      expect(find.text('40 kg from Nimal Silva'), findsOneWidget);
      expect(find.text('Agreed'), findsOneWidget);
    });

    testWidgets('a fulfilled one is not offered to the market', (tester) async {
      only(testDemand(status: 'FULFILLED', committed: 100, supplied: 100));
      await openDemand(tester);
      expect(button('Add to market'), findsNothing);
    });

    testWidgets('without the posts, there is a retry and no button', (
      tester,
    ) async {
      when(demands.posts).thenAnswer((_) async => throw _offline);
      await openDemand(tester);
      expect(button('Add to market'), findsNothing);
      await reveal(tester, find.text('Try again'));
      expect(find.text(_offlineText), findsOneWidget);
    });

    testWidgets('fits a small phone with large text', (tester) async {
      when(() => demands.supplies('demand-1'))
          .thenAnswer((_) async => [testSupply()]);
      await openDemand(tester, textScale: 2);
      expect(tester.takeException(), isNull);
    });
  });

  group('new', () {
    testWidgets('loading the products', (tester) async {
      final answer = Completer<List<Product>>();
      when(demands.products).thenAnswer((_) => answer.future);
      await openDemands(tester);
      await tester.tap(button('New demand'));
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
      expect(find.byType(LoadingRows), findsOneWidget);
      answer.complete([]);
    });

    testWidgets('with no products, says where to add them', (tester) async {
      when(demands.products).thenAnswer((_) async => []);
      await openNew(tester);
      expect(find.textContaining('You have no products yet.'), findsOneWidget);
    });

    testWidgets('products fail to load, then a retry', (tester) async {
      when(demands.products).thenAnswer((_) async => throw _offline);
      await openNew(tester);
      expect(find.text(_offlineText), findsOneWidget);

      when(demands.products).thenAnswer((_) async => [testProduct()]);
      await tap(tester, find.text('Try again'));
      expect(button('Add demand'), findsOneWidget);
    });

    testWidgets('saves and opens the new demand', (tester) async {
      await openNew(tester);
      await tester.enterText(find.byType(TextField).first, '60');
      await tap(tester, find.text('Over a week'));
      expect(find.text('First day of the week'), findsOneWidget);
      when(
        demands.list,
      ).thenAnswer((_) async => [testDemand(id: 'demand-2', product: 'Beans')]);
      await tap(tester, button('Add demand'));

      final request =
          verify(() => demands.create(captureAny())).captured.single
              as CreateDemandRequest;
      expect(request.productId, 'product-1');
      expect(request.quantity, 60);
      expect(request.unit, CreateDemandRequestUnit.kg);
      expect(request.period, ConsumptionPeriod.weekly);
      expect(request.fulfillment, DemandFulfillment.atOnce);
      expect(find.text('Demand added'), findsOneWidget);
      expect(find.text('Beans'), findsOneWidget);
      expect(button('Add to market'), findsOneWidget);
    });

    testWidgets('needs a product and a quantity', (tester) async {
      when(demands.products).thenAnswer(
        (_) async => [testProduct(), testProduct(id: 'p2', name: 'Beans')],
      );
      await openNew(tester);
      await tap(tester, button('Add demand'));
      expect(find.text('Choose a product.'), findsOneWidget);
      expect(find.text('Enter how much you need.'), findsOneWidget);
      verifyNever(() => demands.create(any()));
    });

    testWidgets("keeps the input and shows the server's reason", (
      tester,
    ) async {
      when(() => demands.create(any())).thenAnswer((_) async => throw _offline);
      await openNew(tester);
      await tester.enterText(find.byType(TextField).first, '60');
      await tap(tester, button('Add demand'));
      expect(find.text(_offlineText), findsOneWidget);
      expect(find.text('60'), findsOneWidget);
    });

    testWidgets('fits a small phone with large text', (tester) async {
      await openNew(tester, textScale: 2);
      expect(tester.takeException(), isNull);
    });
  });
}
