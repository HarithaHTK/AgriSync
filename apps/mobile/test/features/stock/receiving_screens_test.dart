import 'dart:async';

import 'package:agrisync/app/app.dart';
import 'package:agrisync/app/splash_screen.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/produce_plans/data/produce_plans_repository.dart';
import 'package:agrisync/features/stock/data/stock_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/produce_fakes.dart';
import '../../helpers/pump.dart';
import '../../helpers/stock_fakes.dart';

const _offline = AppFailure(FailureKind.connection);
const _offlineText =
    "Can't reach the server. Check your connection and try again.";

void main() {
  late MockStockRepository stock;

  setUpAll(() {
    registerFallbackValue(
      const ReceiveStockRequest(
        kind: ReceiveStockRequestKind.piece,
        id: '',
        mode: ReceiveStockRequestMode.stock,
      ),
    );
  });

  setUp(() {
    stock = MockStockRepository();
    when(stock.lots).thenAnswer((_) async => [testLot()]);
    when(() => stock.lots(used: true)).thenAnswer((_) async => []);
    when(stock.incoming).thenAnswer((_) async => [testIncoming()]);
    when(() => stock.receive(any())).thenAnswer((_) async => testReceived());
  });

  void only(SellerIncoming item) =>
      when(stock.incoming).thenAnswer((_) async => [item]);

  ReceiveStockRequest sent() =>
      verify(() => stock.receive(captureAny())).captured.single
          as ReceiveStockRequest;

  Future<void> tap(WidgetTester tester, Finder finder) async {
    await tester.ensureVisible(finder);
    await tester.pumpAndSettle();
    await tester.tap(finder);
    await tester.pumpAndSettle();
  }

  final receive = find.widgetWithText(FilledButton, 'Receive');

  Future<void> openStocks(
    WidgetTester tester, {
    Role role = Role.seller,
    double textScale = 1,
  }) async {
    final auth = MockAuthRepository();
    when(auth.me).thenAnswer((_) async => testUser(role: role));
    final plans = MockProducePlansRepository();
    when(plans.list).thenAnswer((_) async => [testPlan()]);
    tester.useSmallPhone(textScale: textScale);
    await tester.pumpWidget(
      ProviderScope(
        retry: (count, error) => null,
        overrides: [
          keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
          authRepositoryProvider.overrideWithValue(auth),
          stockRepositoryProvider.overrideWithValue(stock),
          producePlansRepositoryProvider.overrideWithValue(plans),
        ],
        child: const AgriSyncApp(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.pump(splashDuration);
    await tester.pumpAndSettle();
    if (role == Role.supplier) await tap(tester, find.text('More'));
    await tester.tap(find.text('My stocks'));
    await tester.pumpAndSettle();
  }

  Future<void> openIncoming(WidgetTester tester, {double textScale = 1}) async {
    await openStocks(tester, textScale: textScale);
    await tester.tap(find.text('Incoming'));
    await tester.pumpAndSettle();
  }

  Future<void> openReceive(WidgetTester tester, {double textScale = 1}) async {
    await openIncoming(tester, textScale: textScale);
    await tap(tester, find.text('Carrots'));
  }

  group('list', () {
    testWidgets('loading', (tester) async {
      final answer = Completer<List<SellerIncoming>>();
      when(stock.incoming).thenAnswer((_) => answer.future);
      await openStocks(tester);
      await tester.tap(find.text('Incoming'));
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
      expect(find.byType(LoadingRows), findsOneWidget);
      answer.complete([]);
    });

    testWidgets('says what is coming, from whom and for what', (tester) async {
      when(stock.incoming).thenAnswer(
        (_) async => [
          testIncoming(),
          testIncoming(
            id: 'b',
            kind: 'PURCHASE',
            product: 'Beans',
            status: 'ACCEPTED',
            orderBuyer: null,
          ),
        ],
      );
      await openIncoming(tester);
      expect(find.text('40 kg from Kamal'), findsNWidgets(2));
      expect(
        find.text('Sat, 9 Mar 2030, order for City Grocers'),
        findsOneWidget,
      );
      expect(find.text('Sat, 9 Mar 2030, for your stock'), findsOneWidget);
      expect(find.text('Pending'), findsOneWidget);
    });

    testWidgets('empty', (tester) async {
      when(stock.incoming).thenAnswer((_) async => []);
      await openIncoming(tester);
      expect(find.textContaining('Nothing on its way.'), findsOneWidget);
    });

    testWidgets('error, then a retry', (tester) async {
      when(stock.incoming).thenAnswer((_) async => throw _offline);
      await openIncoming(tester);
      expect(find.text(_offlineText), findsOneWidget);

      when(stock.incoming).thenAnswer((_) async => [testIncoming()]);
      await tap(tester, find.text('Try again'));
      expect(find.text('Carrots'), findsOneWidget);
    });

    testWidgets('a buyer has no incoming tab', (tester) async {
      await openStocks(tester, role: Role.buyer);
      expect(find.text('Incoming'), findsNothing);
      expect(find.text('Tomatoes'), findsOneWidget);
      verifyNever(stock.incoming);
    });
  });

  testWidgets("a supplier's crop opens the crop, where it is harvested", (
    tester,
  ) async {
    only(
      testIncoming(
        id: 'plan-1',
        kind: 'PRODUCE',
        product: 'Tomatoes',
        status: 'AGREED',
        orderBuyer: null,
        cropStatus: 'GROWING',
      ),
    );
    await openStocks(tester, role: Role.supplier);
    await tester.tap(find.text('Incoming'));
    await tester.pumpAndSettle();
    expect(find.text('40 kg expected'), findsOneWidget);
    expect(find.text('Sat, 9 Mar 2030, your own crop'), findsOneWidget);
    expect(find.text('Growing'), findsOneWidget);

    await tap(tester, find.text('Tomatoes'));
    expect(find.text('Update crop'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  group('receive', () {
    testWidgets('all of it into stock, then the quality check', (tester) async {
      when(() => stock.receive(any()))
          .thenAnswer((_) async => testReceived(assigned: 40));
      await openReceive(tester);
      await tap(tester, receive);

      final request = sent();
      expect(request.kind, ReceiveStockRequestKind.piece);
      expect(request.id, 'in-1');
      expect(request.mode, ReceiveStockRequestMode.stock);
      expect(request.quantity, isNull);
      expect(request.unitPrice, isNull);
      expect(
        find.text(
          'Received as LOT-2030-0001. '
          '40 kg set aside for City Grocers.',
        ),
        findsOneWidget,
      );
      expect(find.text('Save check'), findsOneWidget);

      // Back from the check leaves the list, not the form.
      await tester.pageBack();
      await tester.pumpAndSettle();
      expect(find.text('Incoming'), findsOneWidget);
      expect(receive, findsNothing);
    });

    testWidgets('less than was ordered', (tester) async {
      await openReceive(tester);
      await tester.enterText(find.byType(TextField), '35');
      await tap(tester, receive);
      expect(sent().quantity, 35);
    });

    testWidgets('straight to the buyer, with no lot', (tester) async {
      when(() => stock.receive(any()))
          .thenAnswer((_) async => testReceived(lotId: null));
      await openReceive(tester);
      await tap(tester, find.text('Straight to the buyer'));
      expect(find.byType(TextField), findsNothing);
      expect(find.textContaining('It goes to City Grocers'), findsOneWidget);
      await tap(tester, receive);

      final request = sent();
      expect(request.mode, ReceiveStockRequestMode.direct);
      expect(request.quantity, isNull);
      expect(find.text('Received. Deliver it with the order.'), findsOneWidget);
      expect(find.text('Incoming'), findsOneWidget);
    });

    testWidgets('only an order can go straight to the buyer', (tester) async {
      only(testIncoming(kind: 'TRADE', orderBuyer: null, status: 'ACCEPTED'));
      await openReceive(tester);
      expect(find.text('Straight to the buyer'), findsNothing);
    });

    testWidgets('a supply with no price asks for it', (tester) async {
      only(testIncoming(kind: 'SUPPLY', orderBuyer: null, unitPrice: null));
      await openReceive(tester);
      await tap(tester, receive);
      expect(find.text('Enter the price you pay.'), findsOneWidget);
      verifyNever(() => stock.receive(any()));

      await tester.enterText(find.byType(TextField).last, '120');
      await tap(tester, receive);
      expect(sent().unitPrice, 120);
    });

    testWidgets('needs a quantity', (tester) async {
      await openReceive(tester);
      await tester.enterText(find.byType(TextField), '');
      await tap(tester, receive);
      expect(find.text('Enter how much arrived.'), findsOneWidget);
      verifyNever(() => stock.receive(any()));
    });

    testWidgets("keeps the input and shows the server's reason", (
      tester,
    ) async {
      when(() => stock.receive(any())).thenAnswer(
        (_) async => throw const AppFailure(
          FailureKind.conflict,
          serverMessages: ['This piece was already received or is cancelled.'],
        ),
      );
      await openReceive(tester);
      await tester.enterText(find.byType(TextField), '35');
      // Received elsewhere, so it has left the list.
      when(stock.incoming).thenAnswer((_) async => []);
      await tap(tester, receive);

      expect(
        find.text('This piece was already received or is cancelled.'),
        findsOneWidget,
      );
      expect(find.text('35'), findsOneWidget);
    });

    testWidgets('fits a small phone with large text', (tester) async {
      await openReceive(tester, textScale: 2);
      expect(tester.takeException(), isNull);
    });
  });
}
