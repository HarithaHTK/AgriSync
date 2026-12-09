import 'dart:async';

import 'package:agrisync/app/app.dart';
import 'package:agrisync/app/splash_screen.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/offers/data/offers_repository.dart';
import 'package:agrisync/features/produce_plans/data/produce_plans_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/offer_fakes.dart';
import '../../helpers/produce_fakes.dart';
import '../../helpers/pump.dart';

const _offline = AppFailure(FailureKind.connection);
const _offlineText =
    "Can't reach the server. Check your connection and try again.";

void main() {
  late MockOffersRepository offers;
  late MockProducePlansRepository produce;

  setUpAll(() {
    registerFallbackValue(const UpdateProduceOfferRequest());
    registerFallbackValue(
      const CreateProduceOfferRequest(
        product: '',
        unit: CreateProduceOfferRequestUnit.kg,
        quantity: 0,
        unitPrice: 0,
        availableFrom: '',
      ),
    );
  });

  setUp(() {
    offers = MockOffersRepository();
    produce = MockProducePlansRepository();
    when(offers.mine).thenAnswer((_) async => [testOffer()]);
    when(() => offers.create(any())).thenAnswer((_) async => testOffer());
    when(() => offers.update(any(), any())).thenAnswer((_) async {});
    when(produce.list).thenAnswer((_) async => [testPlan()]);
  });

  Future<void> tap(WidgetTester tester, Finder finder) async {
    await tester.ensureVisible(finder);
    await tester.pumpAndSettle();
    await tester.tap(finder);
    await tester.pumpAndSettle();
  }

  Finder button(String label) => find.widgetWithText(FilledButton, label);
  Finder outlined(String label) => find.widgetWithText(OutlinedButton, label);

  /// The whole app, signed in and on the start tab.
  Future<void> openApp(
    WidgetTester tester, {
    Role role = Role.supplier,
    double textScale = 1,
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
          offersRepositoryProvider.overrideWithValue(offers),
          producePlansRepositoryProvider.overrideWithValue(produce),
        ],
        child: const AgriSyncApp(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.pump(splashDuration);
    await tester.pumpAndSettle();
  }

  Future<void> openOffers(
    WidgetTester tester, {
    Role role = Role.supplier,
    double textScale = 1,
    bool settle = true,
  }) async {
    await openApp(tester, role: role, textScale: textScale);
    // Your offers are My stocks' On market tab, as on the web portal. My
    // stocks is under More for a supplier.
    if (role == Role.supplier) {
      await tap(tester, find.text('More'));
      await tester.scrollUntilVisible(
        find.text('My stocks'),
        100,
        scrollable: find.byType(Scrollable).last,
      );
    }
    await tap(tester, find.text('My stocks'));
    await tester.ensureVisible(find.text('On market'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('On market'));
    if (settle) {
      await tester.pumpAndSettle();
    } else {
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
    }
  }

  Future<void> openOffer(WidgetTester tester) async {
    await openOffers(tester);
    await tap(tester, find.text('Tomatoes'));
  }

  Future<void> openSell(WidgetTester tester, {double textScale = 1}) async {
    await openApp(tester, textScale: textScale);
    await tap(tester, find.text('My produce'));
    await tap(tester, find.text('Tomatoes'));
    await tap(tester, outlined('Sell before harvest'));
  }

  List<Map<String, Object?>> updates() => [
    for (final request in verify(
      () => offers.update('offer-1', captureAny()),
    ).captured)
      (request as UpdateProduceOfferRequest).toJson(),
  ];

  group('list', () {
    testWidgets('loading', (tester) async {
      final answer = Completer<List<ProduceOffer>>();
      when(offers.mine).thenAnswer((_) => answer.future);
      await openOffers(tester, settle: false);
      expect(find.byType(LoadingRows), findsOneWidget);
      answer.complete([]);
    });

    testWidgets('shows where each offer stands', (tester) async {
      when(offers.mine).thenAnswer(
        (_) async => [
          testOffer(pending: 2),
          testOffer(id: 'b', product: 'Beans', status: 'DRAFT'),
          testOffer(id: 'c', product: 'Leeks', status: 'CLOSED', taken: 300),
        ],
      );
      await openOffers(tester);
      expect(find.text('On the market'), findsOneWidget);
      expect(find.text('2 requests awaiting you'), findsOneWidget);
      expect(find.text('Not on market'), findsOneWidget);
      expect(find.text('Sold out'), findsOneWidget);
      expect(find.text('300 kg left at Rs. 90.00 per kg'), findsNWidgets(2));
    });

    testWidgets('empty, for a supplier', (tester) async {
      when(offers.mine).thenAnswer((_) async => []);
      await openOffers(tester);
      await tap(tester, find.text('Open My produce'));
      expect(find.text('500 kg expected'), findsOneWidget);
    });

    testWidgets('empty, for a seller', (tester) async {
      when(offers.mine).thenAnswer((_) async => []);
      await openOffers(tester, role: Role.seller);
      expect(
        find.text('No offers yet. Offers you create appear here.'),
        findsOneWidget,
      );
      expect(find.text('Open My produce'), findsNothing);
    });

    testWidgets('error, then retry', (tester) async {
      when(offers.mine).thenThrow(_offline);
      await openOffers(tester);
      expect(find.text(_offlineText), findsOneWidget);

      when(offers.mine).thenAnswer((_) async => [testOffer()]);
      await tap(tester, find.text('Try again'));
      expect(find.text('Tomatoes'), findsOneWidget);
    });
  });

  group('offer', () {
    testWidgets('closing asks first, and says what happens', (tester) async {
      when(offers.mine)
          .thenAnswer((_) async => [testOffer(pending: 1, taken: 100)]);
      await openOffer(tester);
      await tap(tester, outlined('Close offer'));
      expect(find.text('1 request awaiting you is cancelled.'), findsOneWidget);
      expect(find.text('100 kg already sold stays as orders.'), findsOneWidget);
      await tap(tester, find.text('Not now'));
      verifyNever(() => offers.update(any(), any()));

      await tap(tester, outlined('Close offer'));
      await tap(tester, outlined('Close offer').last);
      expect(updates(), [
        {'status': 'CLOSED'},
      ]);
      expect(find.text('Offer closed'), findsOneWidget);
    });

    testWidgets('a draft goes on the market for who is ticked', (tester) async {
      when(offers.mine).thenAnswer((_) async => [testOffer(status: 'DRAFT')]);
      await openOffer(tester);
      await tap(tester, button('Add to market'));
      await tap(tester, find.text('Sellers'));
      await tap(tester, button('Add to market').last);
      expect(updates(), [
        {
          'status': 'OPEN',
          'visibleTo': ['BUYER', 'SUPPLIER'],
        },
      ]);
    });

    testWidgets('a closed offer can be reopened', (tester) async {
      when(offers.mine).thenAnswer((_) async => [testOffer(status: 'CLOSED')]);
      await openOffer(tester);
      await tap(tester, button('Reopen offer'));
      await tap(tester, button('Reopen offer').last);
      expect(updates(), [
        {'status': 'OPEN'},
      ]);
    });

    testWidgets('says why an offer cannot go back', (tester) async {
      when(offers.mine).thenAnswer(
        (_) async => [testOffer(status: 'CLOSED', planStatus: 'HARVESTED')],
      );
      await openOffer(tester);
      expect(button('Reopen offer'), findsNothing);
      expect(find.textContaining('harvested or failed'), findsOneWidget);
      expect(button('Edit offer'), findsOneWidget);
    });

    testWidgets("shows the server's reason", (tester) async {
      when(() => offers.update(any(), any())).thenThrow(
        const AppFailure(FailureKind.invalid, serverMessages: ['Not now.']),
      );
      await openOffer(tester);
      await tap(tester, outlined('Close offer'));
      await tap(tester, outlined('Close offer').last);
      expect(find.text('Not now.'), findsOneWidget);
    });
  });

  group('edit', () {
    Future<void> openEdit(WidgetTester tester) async {
      await openOffer(tester);
      await tap(tester, button('Edit offer'));
    }

    testWidgets('sends only what changed', (tester) async {
      await openEdit(tester);
      await tester.enterText(find.byType(TextField).at(1), '95.5');
      await tap(tester, button('Save changes'));
      expect(updates(), [
        {'unitPrice': 95.5},
      ]);
      expect(find.text('Offer saved'), findsOneWidget);
    });

    testWidgets('can remove the last day', (tester) async {
      when(offers.mine)
          .thenAnswer((_) async => [testOffer(availableUntil: '2030-03-20')]);
      await openEdit(tester);
      await tap(tester, find.byTooltip('Clear date'));
      await tap(tester, button('Save changes'));
      expect(updates(), [
        {'availableUntil': null},
      ]);
    });

    testWidgets('sends nothing when nothing changed', (tester) async {
      await openEdit(tester);
      await tap(tester, button('Save changes'));
      verifyNever(() => offers.update(any(), any()));
      expect(outlined('Close offer'), findsOneWidget);
    });

    testWidgets('keeps the quantity of stock from a lot', (tester) async {
      when(offers.mine).thenAnswer((_) async => [testOffer(lot: 'LOT-1')]);
      await openEdit(tester);
      expect(find.text('Quantity to offer'), findsNothing);
      expect(find.textContaining('Set aside from lot LOT-1'), findsOneWidget);
    });
  });

  group('sell before harvest', () {
    testWidgets('puts the crop on the market with its dates', (tester) async {
      await openSell(tester);
      await tester.enterText(find.byType(TextField).at(1), '90');
      await tap(tester, button('Add to market'));

      final created =
          verify(() => offers.create(captureAny())).captured.single
              as CreateProduceOfferRequest;
      expect(created.toJson(), {
        'producePlanId': 'plan-1',
        'product': 'Tomatoes',
        'unit': 'kg',
        'quantity': 500,
        'unitPrice': 90,
        'availableFrom': '2030-03-04',
        'location': 'North field',
      });
      expect(updates(), [
        {
          'status': 'OPEN',
          'visibleTo': ['BUYER', 'SELLER', 'SUPPLIER'],
        },
      ]);
      expect(find.text('Added to the market'), findsOneWidget);
    });

    testWidgets('asks for what is missing', (tester) async {
      when(produce.list).thenAnswer((_) async => [testPlan(onMarket: true)]);
      await openSell(tester);
      // With an offer already, no quantity is guessed.
      await tap(tester, button('Add to market'));
      expect(find.text('Enter how much to offer.'), findsOneWidget);
      expect(find.text('Enter your price.'), findsOneWidget);
      verifyNever(() => offers.create(any()));
    });

    testWidgets('a saved offer that failed to publish opens', (tester) async {
      when(() => offers.update(any(), any())).thenThrow(_offline);
      when(offers.mine).thenAnswer((_) async => [testOffer(status: 'DRAFT')]);
      await openSell(tester);
      await tester.enterText(find.byType(TextField).at(1), '90');
      await tap(tester, button('Add to market'));

      expect(
        find.text('Saved, but not on the market yet. $_offlineText'),
        findsOneWidget,
      );
      expect(find.text('Not on market'), findsOneWidget);
      verify(() => offers.create(any())).called(1);
    });

    testWidgets('a harvested crop cannot be sold this way', (tester) async {
      when(produce.list).thenAnswer(
        (_) async => [testPlan(status: 'HARVESTED', harvestedQuantity: 1)],
      );
      await openApp(tester);
      await tap(tester, find.text('My produce'));
      await tap(tester, find.text('Tomatoes'));
      expect(outlined('Sell before harvest'), findsNothing);
    });
  });

  group('200% text', () {
    testWidgets('offer and edit fit', (tester) async {
      when(offers.mine).thenAnswer((_) async => [testOffer(pending: 3)]);
      await openOffers(tester, textScale: 2);
      await tap(tester, find.text('Tomatoes'));
      await tap(tester, button('Edit offer'));
      expect(tester.takeException(), isNull);
    });

    testWidgets('selling fits', (tester) async {
      await openSell(tester, textScale: 2);
      expect(tester.takeException(), isNull);
    });
  });
}
