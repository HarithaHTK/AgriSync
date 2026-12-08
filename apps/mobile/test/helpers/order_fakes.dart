import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/features/orders/data/orders_repository.dart';
import 'package:mocktail/mocktail.dart';

import 'stock_fakes.dart';

class MockOrdersRepository extends Mock implements OrdersRepository {}

SellerOrder testOrder({
  String id = 'order-1',
  String product = 'Tomatoes',
  String status = 'IN_PROGRESS',
  String date = '2030-03-10',
  num assigned = 0,
  String source = 'MARKET',
  String? supplyStatus = 'PENDING',
  String? pieceStatus,
  String? planRisk,
  num pendingRequests = 0,
  List<String>? postFor,
  List<Map<String, Object?>> stock = const [],
  List<Map<String, Object?>> pieces = const [],
}) => SellerOrder.fromJson({
  'id': id,
  'requestId': source == 'MARKET' ? 'request-1' : null,
  'source': source,
  'trader': null,
  'fromTradeRequestId': null,
  'buyerName': 'Green Hotel',
  'status': status,
  'notes': null,
  'buyer': {'firstName': 'Green', 'lastName': 'Hotel'},
  'product': product,
  'unit': 'kg',
  'period': 'DAILY',
  'periodStart': date,
  'periodEnd': date,
  'portionDueDate': null,
  'quantity': 80,
  'unitPrice': 150,
  'date': date,
  'buyerSupplyStatus': supplyStatus,
  'buyerPieceStatus': pieceStatus,
  'planRisk': planRisk,
  'pieces': pieces,
  'stock': stock,
  'fromStock': assigned,
  'assigned': assigned,
  'received': assigned,
  'unassigned': 80 - assigned,
  'revenue': 12000,
  'cost': 0,
  'margin': 12000,
  'costIncomplete': false,
  'post': postFor == null
      ? null
      : {'id': 'post-1', 'status': 'OPEN', 'visibleTo': postFor},
  'pendingRequests': pendingRequests,
  'deliveredAt': status == 'DELIVERED' ? '2030-03-10T04:00:00.000Z' : null,
  'createdAt': '2030-03-01T04:00:00.000Z',
});

OrderStockPlan testStockPlan({
  num requested = 80,
  num covered = 80,
  num awaiting = 0,
  num expired = 0,
}) => OrderStockPlan.fromJson({
  'requested': requested,
  'covered': covered,
  'shortfall': requested - covered,
  'available': covered,
  'open': 80,
  'lines': [
    if (covered > 0) {'lot': testLot().toJson(), 'take': covered},
  ],
  'usable': <Object>[],
  'awaitingInspectionLots': awaiting,
  'expiredLots': expired,
});
