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

void main() {
  late MockOrdersRepository orders;

  setUpAll(() {
    registerFallbackValue(SellerOrderStatus.ready);
    registerFallbackValue(
      const ReceiveStockRequest(
        kind: ReceiveStockRequestKind.piece,
        id: '',
        mode: ReceiveStockRequestMode.stock,
      ),
    );
    registerFallbackValue(const AssignOrderStockRequest(quantity: 0));
    registerFallbackValue(
      const CreateOrderPieceRequest(supplierName: '', quantity: 0, date: ''),
    );
  });

  setUp(() {
    orders = MockOrdersRepository();
    when(orders.list).thenAnswer((_) async => [testOrder()]);
    when(() => orders.setStatus(any(), any())).thenAnswer((_) async {});
    when(() => orders.assignStock(any(), any())).thenAnswer((_) async {});
    when(() => orders.addSupplier(any(), any())).thenAnswer((_) async {});
    when(() => orders.askMarket(any(), any())).thenAnswer((_) async {});
    when(() => orders.previewStock(any(), any()))
        .thenAnswer((_) async => testStockPlan());
  });

  void only(SellerOrder order) =>
      when(orders.list).thenAnswer((_) async => [order]);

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

  Future<void> openOrders(
    WidgetTester tester, {
    Role role = Role.seller,
    double textScale = 1,
    bool settle = true,
  }) async {
    final auth = MockAuthRepository();
    when(auth.me).thenAnswer((_) async => testUser(role: role));
    final stock = MockStockRepository();
    when(stock.lots).thenAnswer((_) async => []);
    when(() => stock.lots(used: true)).thenAnswer((_) async => []);
    when(stock.incoming)
        .thenAnswer((_) async => [testIncoming(id: 'p1', product: 'Tomatoes')]);
    when(() => stock.receive(any())).thenAnswer((_) async {
      when(stock.lots).thenAnswer((_) async => [testLot()]);
      return testReceived();
    });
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
          ordersRepositoryProvider.overrideWithValue(orders),
          stockRepositoryProvider.overrideWithValue(stock),
          requestsRepositoryProvider.overrideWithValue(requests),
        ],
        child: const AgriSyncApp(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.pump(splashDuration);
    await tester.pumpAndSettle();
    if (role == Role.buyer) await tap(tester, find.text('More'));
    await tester.tap(find.text('Orders'));
    if (settle) {
      await tester.pumpAndSettle();
    } else {
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
    }
  }

  Future<void> openOrder(WidgetTester tester, {double textScale = 1}) async {
    await openOrders(tester, textScale: textScale);
    await tap(tester, find.text('Tomatoes'));
  }

  group('list', () {
    testWidgets('loading', (tester) async {
      final answer = Completer<List<SellerOrder>>();
      when(orders.list).thenAnswer((_) => answer.future);
      await openOrders(tester, settle: false);
      expect(find.byType(LoadingRows), findsOneWidget);
      answer.complete([]);
    });

    testWidgets('shows who, when and what is still to source', (tester) async {
      when(orders.list).thenAnswer(
        (_) async => [
          testOrder(),
          testOrder(id: 'b', product: 'Beans', status: 'DELIVERED'),
          testOrder(id: 'c', product: 'Leeks', planRisk: 'FAILED'),
        ],
      );
      await openOrders(tester);
      expect(find.text('80 kg for Green Hotel'), findsNWidgets(3));
      expect(
        find.text('Deliver Sun, 10 Mar 2030, 80 kg to source'),
        findsNWidgets(2),
      );
      expect(find.text('In progress'), findsOneWidget);
      expect(find.text('Crop failed'), findsOneWidget);
    });

    testWidgets('empty, worded for the role', (tester) async {
      when(orders.list).thenAnswer((_) async => []);
      await openOrders(tester, role: Role.buyer);
      expect(find.textContaining('when you sell stock'), findsOneWidget);
    });

    testWidgets('error, then a retry', (tester) async {
      when(orders.list).thenThrow(_offline);
      await openOrders(tester);
      expect(find.text(_offlineText), findsOneWidget);

      when(orders.list).thenAnswer((_) async => [testOrder()]);
      await tap(tester, find.text('Try again'));
      expect(find.text('Tomatoes'), findsOneWidget);
    });
  });

  group('order', () {
    testWidgets('with something to source, it cannot be delivered', (
      tester,
    ) async {
      await openOrder(tester);
      expect(button('Assign stock'), findsOneWidget);
      expect(button('Mark delivered'), findsNothing);
      expect(outlined('Mark ready'), findsOneWidget);
    });

    testWidgets('fully sourced, it is delivered after a confirmation', (
      tester,
    ) async {
      only(testOrder(assigned: 80));
      await openOrder(tester);
      await tap(tester, button('Mark delivered'));
      expect(find.text("This can't be undone."), findsOneWidget);
      verifyNever(() => orders.setStatus(any(), any()));

      await tap(tester, button('Mark delivered').last);
      verify(() => orders.setStatus('order-1', SellerOrderStatus.delivered))
          .called(1);
      expect(find.text('Marked as delivered'), findsOneWidget);
    });

    testWidgets('cancelling says what is undone first', (tester) async {
      await openOrder(tester);
      await reveal(tester, outlined('Cancel order'));
      await tap(tester, outlined('Cancel order'));
      expect(find.textContaining('demand reopens'), findsOneWidget);
      await tap(tester, outlined('Cancel order').last);
      verify(() => orders.setStatus('order-1', SellerOrderStatus.cancelled))
          .called(1);
    });

    testWidgets('a refusal shows the reason', (tester) async {
      when(() => orders.setStatus(any(), any())).thenThrow(
        const AppFailure(
          FailureKind.invalid,
          serverMessages: ['This order is cancelled.'],
        ),
      );
      await openOrder(tester);
      await tap(tester, outlined('Mark ready'));
      expect(find.text('This order is cancelled.'), findsOneWidget);
    });

    testWidgets('one the buyer cancelled can only be cancelled', (
      tester,
    ) async {
      only(testOrder(supplyStatus: 'CANCELLED'));
      await openOrder(tester);
      expect(find.textContaining('The buyer cancelled'), findsOneWidget);
      expect(find.byType(FilledButton), findsNothing);
      expect(outlined('Mark ready'), findsNothing);
      await reveal(tester, outlined('Cancel order'));
    });

    testWidgets('a delivered order has no buttons', (tester) async {
      only(testOrder(status: 'DELIVERED', assigned: 80));
      await openOrder(tester);
      expect(find.byType(FilledButton), findsNothing);
      expect(find.byType(OutlinedButton), findsNothing);
    });

    testWidgets('shows what fills it', (tester) async {
      only(
        testOrder(
          assigned: 50,
          stock: [
            {
              'id': 'a1',
              'code': 'OUT-1',
              'quantity': 30,
              'assignedAt': '2030-03-02T04:00:00.000Z',
              'lines': [
                {
                  'lotId': 'lot-1',
                  'lotCode': 'LOT-2030-0001',
                  'supplierName': 'Sunil',
                  'quality': 'GOOD',
                  'bestBefore': '2030-03-20',
                  'quantity': 30,
                },
              ],
            },
          ],
          pieces: [
            {
              'id': 'p1',
              'supplierName': 'Kamal',
              'supplierPhone': null,
              'quantity': 20,
              'unitPrice': 100,
              'date': '2030-03-09',
              'notes': null,
              'status': 'CONFIRMED',
              'supplierUserId': null,
              'lotId': null,
              'lotCode': null,
              'createdAt': '2030-03-02T04:00:00.000Z',
            },
          ],
        ),
      );
      await openOrder(tester);
      await reveal(tester, find.text('LOT-2030-0001'));
      await reveal(tester, find.text('20 kg from Kamal'));
      expect(find.text('Confirmed'), findsOneWidget);
    });
  });

  for (final role in [Role.seller, Role.supplier, Role.buyer]) {
    testWidgets('requests waiting on an order open for a ${role.toJson()}', (
      tester,
    ) async {
      only(testOrder(pendingRequests: 2));
      await openOrders(tester, role: role);
      await tap(tester, find.text('Tomatoes'));
      await reveal(tester, find.text('2 requests awaiting you'));
      await tap(tester, find.text('2 requests awaiting you'));
      expect(find.widgetWithText(AppBar, 'Requests received'), findsOneWidget);

      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(find.widgetWithText(AppBar, 'Orders'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }

  for (final role in [Role.seller, Role.supplier]) {
    testWidgets('a ${role.toJson()} receives a part from the order', (
      tester,
    ) async {
      only(
        testOrder(
          pieces: [
            {
              'id': 'p1',
              'supplierName': 'Kamal',
              'supplierPhone': null,
              'quantity': 40,
              'unitPrice': 100,
              'date': '2030-03-09',
              'notes': null,
              'status': 'PENDING',
              'supplierUserId': null,
              'lotId': null,
              'lotCode': null,
              'createdAt': '2030-03-02T04:00:00.000Z',
            },
          ],
        ),
      );
      await openOrders(tester, role: role);
      await tap(tester, find.text('Tomatoes'));
      await reveal(tester, find.text('Receive from Kamal'));
      await tap(tester, find.text('Receive from Kamal'));
      expect(find.widgetWithText(AppBar, 'Receive'), findsOneWidget);
      await tap(tester, button('Receive'));
      expect(find.text('Save check'), findsOneWidget);

      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(find.text('Receive from Kamal'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }

  group('assign stock', () {
    Future<void> openAssign(WidgetTester tester) async {
      await openOrder(tester);
      await tap(tester, button('Assign stock'));
    }

    AssignOrderStockRequest sent() =>
        verify(() => orders.assignStock('order-1', captureAny()))
                .captured
                .single
            as AssignOrderStockRequest;

    testWidgets('loading', (tester) async {
      final answer = Completer<OrderStockPlan>();
      when(() => orders.previewStock(any(), any()))
          .thenAnswer((_) => answer.future);
      await openOrder(tester);
      await tester.tap(button('Assign stock'));
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
      expect(find.byType(LoadingRows), findsOneWidget);
      answer.complete(testStockPlan());
    });

    testWidgets('shows the lots, then assigns those', (tester) async {
      await openAssign(tester);
      expect(find.text('LOT-2030-0001'), findsOneWidget);
      verifyNever(() => orders.assignStock(any(), any()));

      await tap(tester, button('Assign 80 kg'));
      final request = sent();
      expect(request.quantity, 80);
      expect(request.lotIds, ['lot-1']);
      expect(find.text('Stock assigned'), findsOneWidget);
    });

    testWidgets('with too little, assigns what there is', (tester) async {
      when(() => orders.previewStock(any(), any()))
          .thenAnswer((_) async => testStockPlan(covered: 30));
      await openAssign(tester);
      expect(
        find.text('Your stock covers only 30 kg of 80 kg.'),
        findsOneWidget,
      );
      await tap(tester, button('Assign 30 kg'));
      expect(sent().quantity, 30);
    });

    testWidgets('a changed quantity shows the lots again first', (
      tester,
    ) async {
      await openAssign(tester);
      await tester.enterText(find.byType(TextField), '25');
      await tester.pumpAndSettle();
      expect(button('Assign 80 kg'), findsNothing);
      await tap(tester, button('Show lots'));
      verify(() => orders.previewStock('order-1', 25)).called(1);
    });

    testWidgets('empty, saying what was left out', (tester) async {
      when(() => orders.previewStock(any(), any())).thenAnswer(
        (_) async => testStockPlan(covered: 0, awaiting: 2, expired: 1),
      );
      await openAssign(tester);
      expect(find.textContaining('no stock that can be used'), findsOneWidget);
      expect(find.textContaining('2 lots of this await'), findsOneWidget);
      expect(find.textContaining('1 lot will be past'), findsOneWidget);
      expect(find.byType(FilledButton), findsNothing);
    });

    for (final role in [Role.seller, Role.supplier, Role.buyer]) {
      testWidgets('My stocks opens from here for a ${role.toJson()}', (
        tester,
      ) async {
        when(() => orders.previewStock(any(), any()))
            .thenAnswer((_) async => testStockPlan(covered: 30, awaiting: 1));
        await openOrders(tester, role: role);
        await tap(tester, find.text('Tomatoes'));
        await tap(tester, button('Assign stock'));
        await tap(tester, find.text('Open My stocks'));
        expect(find.widgetWithText(AppBar, 'My stocks'), findsOneWidget);
        expect(tester.takeException(), isNull);
      });
    }

    testWidgets('error, then a retry', (tester) async {
      when(() => orders.previewStock(any(), any())).thenThrow(_offline);
      await openAssign(tester);
      expect(find.text(_offlineText), findsOneWidget);

      when(() => orders.previewStock(any(), any()))
          .thenAnswer((_) async => testStockPlan());
      await tap(tester, find.text('Try again'));
      expect(button('Assign 80 kg'), findsOneWidget);
    });

    testWidgets('a refusal shows the reason and the lots again', (
      tester,
    ) async {
      when(() => orders.assignStock(any(), any())).thenThrow(
        const AppFailure(
          FailureKind.conflict,
          serverMessages: ['Stock changed meanwhile.'],
        ),
      );
      await openAssign(tester);
      clearInteractions(orders);
      await tap(tester, button('Assign 80 kg'));
      expect(find.text('Stock changed meanwhile.'), findsOneWidget);
      verify(() => orders.previewStock('order-1', 80)).called(1);
    });
  });

  testWidgets('an order and its stock form fit at 200% text', (tester) async {
    when(() => orders.previewStock(any(), any())).thenAnswer(
      (_) async => testStockPlan(covered: 30, awaiting: 1, expired: 1),
    );
    await openOrder(tester, textScale: 2);
    await tap(tester, button('Assign stock'));
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });

  group('sourcing', () {
    Future<void> openSupplierForm(
      WidgetTester tester, {
      double textScale = 1,
    }) async {
      await openOrder(tester, textScale: textScale);
      await reveal(tester, outlined('Add supplier'));
      await tap(tester, outlined('Add supplier'));
    }

    CreateOrderPieceRequest added() =>
        verify(() => orders.addSupplier('order-1', captureAny()))
                .captured
                .single
            as CreateOrderPieceRequest;

    testWidgets('shows how much is sourced', (tester) async {
      only(testOrder(assigned: 30));
      await openOrder(tester);
      expect(find.text('30 kg of 80 kg sourced'), findsOneWidget);
    });

    testWidgets('adds a supplier for what is left', (tester) async {
      only(testOrder(assigned: 30));
      await openSupplierForm(tester);
      await tester.enterText(find.byType(TextField).at(0), ' Sunil ');
      await tap(tester, button('Add supplier'));

      final piece = added();
      expect(piece.supplierName, 'Sunil');
      expect(piece.quantity, 50);
      expect(piece.date, '2030-03-10');
      expect(piece.supplierPhone, isNull);
      expect(piece.unitPrice, isNull);
      expect(find.text('Supplier added'), findsOneWidget);
    });

    testWidgets('sends the optional details', (tester) async {
      await openSupplierForm(tester);
      await tester.enterText(find.byType(TextField).at(0), 'Sunil');
      await tap(tester, find.text('More details'));
      await tester.enterText(find.byType(TextField).at(2), '0771234567');
      await tester.enterText(find.byType(TextField).at(3), '120');
      await tap(tester, button('Add supplier'));

      final piece = added();
      expect(piece.supplierPhone, (value: '0771234567'));
      expect(piece.unitPrice, (value: 120));
    });

    testWidgets('shows what a supplier is paid and their phone', (
      tester,
    ) async {
      only(
        testOrder(
          assigned: 20,
          pieces: [
            {
              'id': 'piece-1',
              'supplierName': 'Sunil',
              'supplierPhone': '0771234567',
              'quantity': 20,
              'unitPrice': 120,
              'date': '2030-03-09',
              'notes': null,
              'status': 'PENDING',
              'supplierUserId': null,
              'lotId': null,
              'lotCode': null,
              'createdAt': '2030-03-01T04:00:00.000Z',
            },
          ],
        ),
      );
      await openOrder(tester);
      await reveal(tester, find.text('You pay Rs. 120.00 per kg'));
      expect(find.text('0771234567'), findsOneWidget);
    });

    testWidgets('needs a name', (tester) async {
      await openSupplierForm(tester);
      await tap(tester, button('Add supplier'));
      expect(find.text("Enter the supplier's name."), findsOneWidget);
      verifyNever(() => orders.addSupplier(any(), any()));
    });

    testWidgets('keeps the input when refused', (tester) async {
      when(() => orders.addSupplier(any(), any())).thenThrow(
        const AppFailure(
          FailureKind.invalid,
          serverMessages: ['Only 10 kg is left.'],
        ),
      );
      await openSupplierForm(tester);
      await tester.enterText(find.byType(TextField).at(0), 'Sunil');
      await tap(tester, button('Add supplier'));
      expect(find.text('Only 10 kg is left.'), findsOneWidget);
      expect(find.text('Sunil'), findsOneWidget);
    });

    testWidgets('asks the market, suppliers ticked to start', (tester) async {
      await openOrder(tester);
      await reveal(tester, outlined('Ask the market'));
      await tap(tester, outlined('Ask the market'));
      await tap(tester, button('Add to market'));
      verify(() => orders.askMarket('order-1', [MarketRole.supplier]))
          .called(1);
      expect(find.text('Added to the market'), findsOneWidget);
    });

    testWidgets('says when it is already on the market', (tester) async {
      only(testOrder(postFor: ['SUPPLIER']));
      await openOrder(tester);
      await reveal(tester, find.text('On the market, seen by: Suppliers'));
      expect(outlined('Ask the market'), findsNothing);
    });

    testWidgets('a buyer cannot split an order', (tester) async {
      await openOrders(tester, role: Role.buyer);
      await tap(tester, find.text('Tomatoes'));
      expect(find.text('Get the rest'), findsNothing);
    });

    testWidgets('nothing more to get once covered', (tester) async {
      only(testOrder(assigned: 80));
      await openOrder(tester);
      expect(find.text('Get the rest'), findsNothing);
    });

    testWidgets('fits at 200% text', (tester) async {
      await openSupplierForm(tester, textScale: 2);
      expect(tester.takeException(), isNull);
    });
  });
}
