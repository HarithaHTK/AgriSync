import 'dart:async';

import 'package:agrisync/app/app.dart';
import 'package:agrisync/app/splash_screen.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/demands/data/demands_repository.dart';
import 'package:agrisync/features/requests/data/requests_repository.dart';
import 'package:agrisync/features/stock/application/incoming_controller.dart';
import 'package:agrisync/features/stock/data/stock_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/demand_fakes.dart';
import '../../helpers/market_fakes.dart';
import '../../helpers/pump.dart';
import '../../helpers/stock_fakes.dart';

const _offline = AppFailure(FailureKind.connection);
const _offlineText =
    "Can't reach the server. Check your connection and try again.";
const _request = UpdateSupplyStatusRequest(status: SupplyStatus.supplied);

void main() {
  late MockStockRepository stock;
  late MockDemandsRepository demands;

  setUpAll(() => registerFallbackValue(_request));

  setUp(() {
    stock = MockStockRepository();
    demands = MockDemandsRepository();
    when(stock.lots).thenAnswer(
      (_) async => [
        testLot(),
        testLot(
          id: 'lot-2',
          code: 'LOT-2030-0002',
          supplyId: 'supply-1',
          state: 'AWAITING_INSPECTION',
        ),
      ],
    );
    when(() => stock.lots(used: true)).thenAnswer((_) async => []);
    when(stock.deliveries).thenAnswer((_) async => [testDelivery()]);
    when(() => stock.markSupplied(any(), any())).thenAnswer((_) async {});
    when(demands.list).thenAnswer((_) async => [testDemand()]);
    when(demands.posts).thenAnswer((_) async => []);
    when(() => demands.supplies(any())).thenAnswer((_) async => [testSupply()]);
  });

  UpdateSupplyStatusRequest sent() =>
      verify(() => stock.markSupplied('supply-1', captureAny())).captured.single
          as UpdateSupplyStatusRequest;

  Future<void> tap(WidgetTester tester, Finder finder) async {
    await tester.ensureVisible(finder);
    await tester.pumpAndSettle();
    await tester.tap(finder);
    await tester.pumpAndSettle();
  }

  final receive = find.widgetWithText(FilledButton, 'Receive');

  Future<void> openApp(WidgetTester tester, {double textScale = 1}) async {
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
          stockRepositoryProvider.overrideWithValue(stock),
          demandsRepositoryProvider.overrideWithValue(demands),
          requestsRepositoryProvider.overrideWithValue(requests),
        ],
        child: const AgriSyncApp(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.pump(splashDuration);
    await tester.pumpAndSettle();
  }

  Future<void> openIncoming(WidgetTester tester, {double textScale = 1}) async {
    await openApp(tester, textScale: textScale);
    await tester.tap(find.text('My stocks'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Incoming'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Incoming'));
    await tester.pumpAndSettle();
  }

  Future<void> openReceive(WidgetTester tester, {double textScale = 1}) async {
    await openIncoming(tester, textScale: textScale);
    await tap(tester, find.text('Carrots'));
  }

  group('incoming', () {
    testWidgets('loading', (tester) async {
      final answer = Completer<List<IncomingSupply>>();
      when(stock.deliveries).thenAnswer((_) => answer.future);
      await openApp(tester);
      await tester.tap(find.text('My stocks'));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('Incoming'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Incoming'));
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
      expect(find.byType(LoadingRows), findsOneWidget);
      answer.complete([]);
    });

    testWidgets('says what is coming, from whom and when', (tester) async {
      await openIncoming(tester);
      expect(find.text('Carrots'), findsOneWidget);
      expect(find.text('40 kg from Nimal Silva'), findsOneWidget);
      expect(find.text('Expected Sat, 9 Mar 2030'), findsOneWidget);
      verifyNever(stock.incoming);
    });

    testWidgets('empty', (tester) async {
      when(stock.deliveries).thenAnswer((_) async => []);
      await openIncoming(tester);
      expect(
        find.text('Nothing on its way. Supplies for your demands show here.'),
        findsOneWidget,
      );
    });

    testWidgets('error, then retry', (tester) async {
      when(stock.deliveries).thenThrow(_offline);
      await openIncoming(tester);
      expect(find.text(_offlineText), findsOneWidget);

      when(stock.deliveries).thenAnswer((_) async => [testDelivery()]);
      await tap(tester, find.text('Try again'));
      expect(find.text('Carrots'), findsOneWidget);
    });
  });

  group('receive', () {
    testWidgets('today, then the quality check of the new lot', (tester) async {
      await openReceive(tester);
      await tap(tester, receive);

      final request = sent();
      expect(request.status, SupplyStatus.supplied);
      expect(request.date, dayToApi(DateTime.now()));
      expect(request.unitPrice, isNull);
      expect(find.text('Received as LOT-2030-0002.'), findsOneWidget);
      expect(find.text('Save check'), findsOneWidget);
    });

    testWidgets('asks for the price when there is none', (tester) async {
      when(stock.deliveries)
          .thenAnswer((_) async => [testDelivery(unitPrice: null)]);
      await openReceive(tester);
      await tap(tester, receive);
      verifyNever(() => stock.markSupplied(any(), any()));

      await tester.enterText(find.byType(TextField), '95');
      await tap(tester, receive);
      expect(sent().unitPrice, 95);
    });

    testWidgets("keeps the input and shows the server's reason", (
      tester,
    ) async {
      when(stock.deliveries)
          .thenAnswer((_) async => [testDelivery(unitPrice: null)]);
      when(() => stock.markSupplied(any(), any())).thenThrow(
        const AppFailure(
          FailureKind.invalid,
          serverMessages: ['Choose today or earlier.'],
        ),
      );
      await openReceive(tester);
      await tester.enterText(find.byType(TextField), '95');
      await tap(tester, receive);
      expect(find.text('Choose today or earlier.'), findsOneWidget);
      expect(find.text('95'), findsOneWidget);
    });

    testWidgets('goes back when the new lot cannot be loaded', (tester) async {
      await openReceive(tester);
      when(stock.lots).thenThrow(_offline);
      await tap(tester, receive);
      expect(find.text('Received. Check it in My stocks.'), findsOneWidget);
      expect(find.text('Save check'), findsNothing);
    });

    testWidgets('opens from the demand', (tester) async {
      await openApp(tester);
      await tester.tap(find.text('Demands'));
      await tester.pumpAndSettle();
      await tap(tester, find.text('Tomatoes'));
      final fromDemand = find.text('Receive from Nimal Silva');
      await tester.scrollUntilVisible(
        fromDemand,
        100,
        scrollable: find
            .descendant(
              of: find.byType(ListView).last,
              matching: find.byType(Scrollable),
            )
            .first,
      );
      await tap(tester, fromDemand);
      expect(find.text('Day it arrived'), findsOneWidget);
    });

    testWidgets('fits at 200% text', (tester) async {
      await openReceive(tester, textScale: 2);
      expect(tester.takeException(), isNull);
    });
  });

  group('controller', () {
    late ProviderContainer container;

    setUp(() {
      container = ProviderContainer.test(
        retry: (count, error) => null,
        overrides: [
          keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
          authRepositoryProvider.overrideWithValue(MockAuthRepository()),
          stockRepositoryProvider.overrideWithValue(stock),
        ],
      )..listen(buyerReceiveControllerProvider, (_, _) {});
    });

    BuyerReceiveController controller() =>
        container.read(buyerReceiveControllerProvider.notifier);

    test('gives back the lot made from the supply', () async {
      final received = await controller().receive('supply-1', _request);
      expect(received?.lot?.id, 'lot-2');
      expect(container.read(buyerReceiveControllerProvider).busy, isFalse);
    });

    test('keeps the reason after a failure', () async {
      when(() => stock.markSupplied(any(), any()))
          .thenAnswer((_) async => throw _offline);
      expect(await controller().receive('supply-1', _request), isNull);
      expect(
        container.read(buyerReceiveControllerProvider).failure?.kind,
        FailureKind.connection,
      );
    });

    test("a second tap doesn't receive twice", () async {
      final answer = Completer<void>();
      when(() => stock.markSupplied(any(), any()))
          .thenAnswer((_) => answer.future);
      final first = controller().receive('supply-1', _request);
      expect(await controller().receive('supply-1', _request), isNull);
      answer.complete();
      await first;
      verify(() => stock.markSupplied(any(), any())).called(1);
    });
  });
}
