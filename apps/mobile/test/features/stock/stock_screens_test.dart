import 'dart:async';

import 'package:agrisync/app/app.dart';
import 'package:agrisync/app/splash_screen.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/stock/data/stock_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/pump.dart';
import '../../helpers/stock_fakes.dart';

const _offline = AppFailure(FailureKind.connection);
const _offlineText =
    "Can't reach the server. Check your connection and try again.";

void main() {
  late MockStockRepository stock;

  setUpAll(() {
    registerFallbackValue(
      const InspectStockLotRequest(
        quality: InspectStockLotRequestQuality.good,
        bestBefore: '',
      ),
    );
    registerFallbackValue(
      const SellStockRequest(quantity: 0, unitPrice: 0, visibleTo: []),
    );
    registerFallbackValue(const DiscardStockRequest(quantity: 0, reason: ''));
  });

  setUp(() {
    stock = MockStockRepository();
    when(stock.lots).thenAnswer((_) async => [testLot()]);
    when(() => stock.lots(used: true)).thenAnswer((_) async => []);
    when(() => stock.inspect(any(), any())).thenAnswer((_) async {});
    when(() => stock.sell(any(), any())).thenAnswer((_) async {});
    when(() => stock.discard(any(), any())).thenAnswer((_) async {});
    when(() => stock.wasteAll(any(), any())).thenAnswer((_) async {});
  });

  void only(StockLot lot) => when(stock.lots).thenAnswer((_) async => [lot]);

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
  Finder outlined(String label) => find.widgetWithText(OutlinedButton, label);

  Finder field(String label) => find.descendant(
    of: find
        .ancestor(of: find.text(label), matching: find.byType(Column))
        .first,
    matching: find.byType(TextField),
  );

  Future<void> openStocks(
    WidgetTester tester, {
    double textScale = 1,
    bool settle = true,
  }) async {
    final auth = MockAuthRepository();
    when(auth.me).thenAnswer((_) async => testUser(role: Role.seller));
    tester.useSmallPhone(textScale: textScale);
    await tester.pumpWidget(
      ProviderScope(
        retry: (count, error) => null,
        overrides: [
          keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
          authRepositoryProvider.overrideWithValue(auth),
          stockRepositoryProvider.overrideWithValue(stock),
        ],
        child: const AgriSyncApp(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.pump(splashDuration);
    await tester.pumpAndSettle();
    await tester.tap(find.text('My stocks'));
    if (settle) {
      await tester.pumpAndSettle();
    } else {
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
    }
  }

  Future<void> openLot(WidgetTester tester, {double textScale = 1}) async {
    await openStocks(tester, textScale: textScale);
    await tap(tester, find.text('Tomatoes'));
  }

  group('list', () {
    testWidgets('loading', (tester) async {
      final answer = Completer<List<StockLot>>();
      when(stock.lots).thenAnswer((_) => answer.future);
      await openStocks(tester, settle: false);
      expect(find.byType(LoadingRows), findsOneWidget);
      answer.complete([]);
    });

    testWidgets('shows each lot and its state', (tester) async {
      when(stock.lots).thenAnswer(
        (_) async => [
          testLot(),
          testLot(id: 'b', product: 'Beans', state: 'AWAITING_INSPECTION'),
        ],
      );
      await openStocks(tester);
      expect(find.text('80 kg in LOT-2030-0001'), findsNWidgets(2));
      expect(find.text('Best before Wed, 20 Mar 2030'), findsOneWidget);
      expect(find.text('Awaiting inspection'), findsOneWidget);
      expect(find.text('Good'), findsOneWidget);
    });

    testWidgets('empty, and a code can still be typed', (tester) async {
      when(stock.lots).thenAnswer((_) async => []);
      await openStocks(tester);
      expect(find.textContaining('No stock yet.'), findsOneWidget);
      expect(find.byType(TextField), findsOneWidget);
    });

    testWidgets('error, then a retry', (tester) async {
      when(stock.lots).thenThrow(_offline);
      await openStocks(tester);
      expect(find.text(_offlineText), findsOneWidget);

      when(stock.lots).thenAnswer((_) async => [testLot()]);
      await tap(tester, find.text('Try again'));
      expect(find.text('Tomatoes'), findsOneWidget);
    });

    testWidgets('a typed code opens a used up lot', (tester) async {
      final used = testLot(
        id: 'old',
        code: 'LOT-OLD',
        product: 'Leeks',
        state: 'DEPLETED',
        remaining: 0,
      );
      when(() => stock.findByCode('LOT-OLD')).thenAnswer((_) async => used);
      when(() => stock.lots(used: true)).thenAnswer((_) async => [used]);
      await openStocks(tester);
      await tester.enterText(find.byType(TextField), ' LOT-OLD ');
      // Not `tap`, whose scrolling would also swipe to the next tab.
      await tester.tap(find.byTooltip('Find lot'));
      await tester.pumpAndSettle();

      expect(find.text('Nothing is left in this lot.'), findsOneWidget);
      expect(find.byType(FilledButton), findsNothing);
      expect(outlined('Discard'), findsNothing);
    });

    testWidgets('a code no lot has says so', (tester) async {
      when(() => stock.findByCode('NOPE'))
          .thenThrow(const AppFailure(FailureKind.notFound));
      await openStocks(tester);
      await tester.enterText(find.byType(TextField), 'NOPE');
      // Not `tap`, whose scrolling would also swipe to the next tab.
      await tester.tap(find.byTooltip('Find lot'));
      await tester.pumpAndSettle();
      expect(find.text('No stock lot with that code.'), findsOneWidget);
    });
  });

  testWidgets('a lot with nothing free is checked at its full amount', (
    tester,
  ) async {
    only(testLot(state: 'AWAITING_INSPECTION', remaining: 0));
    await openLot(tester);
    unawaited(
      GoRouter.of(tester.element(find.byType(Scaffold).last))
          .push('/stocks/lot-1/inspect'),
    );
    await tester.pumpAndSettle();
    expect(find.text('100 kg in LOT-2030-0001'), findsOneWidget);
  });

  group('lot', () {
    testWidgets('an uninspected lot can be inspected, not sold', (
      tester,
    ) async {
      only(testLot(state: 'AWAITING_INSPECTION'));
      await openLot(tester);
      expect(button('Inspect'), findsOneWidget);
      expect(button('Sell'), findsNothing);
      expect(outlined('Discard'), findsOneWidget);
    });

    testWidgets('a lot past best-before can only be discarded', (tester) async {
      only(testLot(state: 'EXPIRED'));
      await openLot(tester);
      expect(button('Sell'), findsNothing);
      expect(outlined('Discard'), findsOneWidget);
      await reveal(tester, find.text('Change quality check'));
    });

    testWidgets('shows what has left it', (tester) async {
      only(
        testLot(
          storage: 'Cold room',
          temperature: 4,
          releases: [
            {
              'id': 'r1',
              'kind': 'DISCARDED',
              'quantity': 20,
              'reason': 'Bruised',
              'releasedAt': '2030-03-06T04:00:00.000Z',
            },
          ],
        ),
      );
      await openLot(tester);
      await reveal(tester, find.text('4 °C'));
      expect(find.text('Cold room'), findsOneWidget);
      await reveal(tester, find.text('Bruised'));
      expect(find.textContaining('Discarded: 20 kg'), findsOneWidget);
      expect(find.text('Bruised'), findsOneWidget);
    });
  });

  group('inspect', () {
    testWidgets('quality and best-before are needed', (tester) async {
      only(testLot(state: 'AWAITING_INSPECTION'));
      await openLot(tester);
      await tap(tester, button('Inspect'));
      await tap(tester, button('Save check'));
      expect(find.textContaining('Choose the quality.'), findsOneWidget);
      expect(
        find.textContaining('Choose the best-before day.'),
        findsOneWidget,
      );
      verifyNever(() => stock.inspect(any(), any()));
    });

    testWidgets('sends only what changed', (tester) async {
      only(testLot(storage: 'Cold room', temperature: 4));
      await openLot(tester);
      await reveal(tester, find.text('Change quality check'));
      await tap(tester, find.text('Change quality check'));
      await tap(tester, find.text('Fair'));
      await tap(tester, find.text('More details'));
      await tester.ensureVisible(field('Temperature (optional)'));
      await tester.enterText(field('Temperature (optional)'), '-2.5');
      await tester.enterText(field('Storage place (optional)'), '');
      await tap(tester, button('Save check'));

      final sent =
          verify(() => stock.inspect('lot-1', captureAny())).captured.single
              as InspectStockLotRequest;
      expect(sent.toJson(), {
        'quality': 'FAIR',
        'bestBefore': '2030-03-20',
        'storageLocation': null,
        'temperatureC': -2.5,
      });
      expect(find.text('Quality check saved'), findsOneWidget);
    });
  });

  group('sell', () {
    testWidgets('offers all that is left to everyone', (tester) async {
      await openLot(tester);
      await tap(tester, button('Sell'));
      await tester.enterText(field('Your price'), '120');
      await tap(tester, button('Add to market'));

      final sent =
          verify(() => stock.sell('lot-1', captureAny())).captured.single
              as SellStockRequest;
      expect(sent.quantity, 80);
      expect(sent.unitPrice, 120);
      expect(sent.visibleTo.length, 3);
    });

    testWidgets('a refusal keeps what was typed', (tester) async {
      when(() => stock.sell(any(), any())).thenThrow(
        const AppFailure(
          FailureKind.invalid,
          serverMessages: ['Only 80 kg is left in this lot.'],
        ),
      );
      await openLot(tester);
      await tap(tester, button('Sell'));
      await tester.enterText(field('Your price'), '120');
      await tap(tester, button('Add to market'));
      expect(find.text('Only 80 kg is left in this lot.'), findsOneWidget);
      expect(find.text('120'), findsOneWidget);
    });
  });

  group('discard', () {
    Future<void> openDiscard(WidgetTester tester) async {
      await openLot(tester);
      await tap(tester, outlined('Discard'));
    }

    testWidgets('part of a lot, after a confirmation', (tester) async {
      await openDiscard(tester);
      await tester.enterText(field('How much to discard'), '5');
      await tester.enterText(field('Why'), 'Bruised');
      await tap(tester, outlined('Discard'));
      expect(find.text("This can't be undone."), findsOneWidget);
      verifyNever(() => stock.discard(any(), any()));

      await tap(tester, outlined('Discard').last);
      final sent =
          verify(() => stock.discard('lot-1', captureAny())).captured.single
              as DiscardStockRequest;
      expect(sent.quantity, 5);
      expect(sent.reason, 'Bruised');
    });

    testWidgets('an expired lot goes whole, with its market stock', (
      tester,
    ) async {
      only(testLot(state: 'EXPIRED', onMarket: 30));
      await openDiscard(tester);
      await tap(tester, outlined('Discard'));
      expect(find.textContaining('30 kg still on the market'), findsOneWidget);
      await tap(tester, outlined('Discard').last);
      verify(() => stock.wasteAll('lot-1', 'Past best-before')).called(1);
    });

    testWidgets('needs an amount and a reason', (tester) async {
      await openDiscard(tester);
      await tap(tester, outlined('Discard'));
      expect(find.textContaining('Enter how much to discard.'), findsOneWidget);
      expect(find.textContaining('Say why it is discarded.'), findsOneWidget);
    });
  });

  testWidgets('the lot and its forms fit at 200% text', (tester) async {
    only(testLot(storage: 'Cold room', temperature: 4, onMarket: 10));
    await openLot(tester, textScale: 2);
    await tap(tester, button('Sell'));
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    await tap(tester, outlined('Discard'));
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    await reveal(tester, find.text('Change quality check'));
    await tap(tester, find.text('Change quality check'));
    await tap(tester, find.text('More details'));
    expect(tester.takeException(), isNull);
  });
}
