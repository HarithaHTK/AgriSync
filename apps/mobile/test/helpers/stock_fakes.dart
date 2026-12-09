import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/features/stock/data/stock_repository.dart';
import 'package:mocktail/mocktail.dart';

class MockStockRepository extends Mock implements StockRepository {}

StockLot testLot({
  String id = 'lot-1',
  String code = 'LOT-2030-0001',
  String product = 'Tomatoes',
  String state = 'FRESH',
  String? supplyId,
  num remaining = 80,
  num onMarket = 0,
  String? quality = 'GOOD',
  String? bestBefore = '2030-03-20',
  String? storage,
  num? temperature,
  List<Map<String, Object?>> releases = const [],
}) {
  final inspected = state != 'AWAITING_INSPECTION';
  return StockLot.fromJson({
    'id': id,
    'code': code,
    'supplyId': supplyId,
    'offerRequestId': null,
    'pieceId': null,
    'productId': null,
    'product': product,
    'category': null,
    'unit': 'kg',
    'supplierName': 'Sunil Perera',
    'manual': false,
    'quantity': 100,
    'remaining': remaining,
    'stockedAt': '2030-03-05',
    'quality': inspected ? quality : null,
    'bestBefore': inspected ? bestBefore : null,
    'sellFrom': null,
    'onMarket': onMarket,
    'daysLeft': null,
    'state': state,
    'inspectedBy': null,
    'inspectedAt': inspected ? '2030-03-06T04:00:00.000Z' : null,
    'storageLocation': storage,
    'temperatureC': temperature,
    'moisturePct': null,
    'notes': null,
    'releases': releases,
    'createdAt': '2030-03-05T04:00:00.000Z',
  });
}

SellerIncoming testIncoming({
  String id = 'in-1',
  String kind = 'PIECE',
  String product = 'Carrots',
  num quantity = 40,
  num? unitPrice = 100,
  String status = 'PENDING',
  String? orderBuyer = 'City Grocers',
  String? cropStatus,
}) => SellerIncoming.fromJson({
  'kind': kind,
  'id': id,
  'product': product,
  'unit': 'kg',
  'quantity': quantity,
  'unitPrice': unitPrice,
  'supplierName': 'Kamal',
  'date': '2030-03-09',
  'status': status,
  'orderId': orderBuyer == null ? null : 'order-1',
  'orderBuyer': orderBuyer,
  'demandId': null,
  'demandLabel': null,
  'cropStatus': cropStatus,
  'notes': null,
});

ReceiveStockResult testReceived({String? lotId = 'lot-1', num assigned = 0}) =>
    ReceiveStockResult(
      lotId: lotId,
      lotCode: lotId == null ? null : 'LOT-2030-0001',
      assigned: assigned,
    );

IncomingSupply testDelivery({
  String id = 'supply-1',
  num? unitPrice = 120,
  String status = 'AGREED',
}) => IncomingSupply.fromJson({
  'id': id,
  'demandId': 'demand-1',
  'productId': 'product-1',
  'product': 'Carrots',
  'category': null,
  'unit': 'kg',
  'supplierName': 'Nimal Silva',
  'date': '2030-03-09',
  'quantity': 40,
  'unitPrice': unitPrice,
  'status': status,
  'notes': null,
});
