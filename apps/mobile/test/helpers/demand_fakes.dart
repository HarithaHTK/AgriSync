import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/features/demands/data/demands_repository.dart';
import 'package:mocktail/mocktail.dart';

class MockDemandsRepository extends Mock implements DemandsRepository {}

Demand testDemand({
  String id = 'demand-1',
  String product = 'Tomatoes',
  String period = 'WEEKLY',
  String start = '2030-03-04',
  String end = '2030-03-10',
  String status = 'PENDING',
  num committed = 40,
  num supplied = 0,
  String unit = 'kg',
  List<Map<String, Object?>> portions = const [],
}) => Demand.fromJson({
  'id': id,
  'productId': 'product-1',
  'product': product,
  'category': null,
  'period': period,
  'periodStart': start,
  'periodEnd': end,
  'quantity': 100,
  'unit': unit,
  'fulfillment': portions.isEmpty ? 'AT_ONCE' : 'PORTIONS',
  'portions': portions,
  'notes': null,
  'supplied': supplied,
  'agreed': committed - supplied,
  'pending': 0,
  'committed': committed,
  'notArranged': committed < 100 ? 100 - committed : 0,
  'status': status,
  'createdAt': '2030-03-01T04:00:00.000Z',
});

Map<String, Object?> testPortion(String id, String due, {num committed = 0}) =>
    {
      'id': id,
      'dueDate': due,
      'quantity': 50,
      'supplied': 0,
      'committed': committed,
      'notArranged': 50 - committed,
    };

FeedPost testDemandPost({
  String demandId = 'demand-1',
  String status = 'OPEN',
  List<String> visibleTo = const ['SELLER'],
}) => FeedPost.fromJson({
  'id': 'post-1',
  'source': 'BUYER',
  'visibleTo': visibleTo,
  'demandId': demandId,
  'orderId': null,
  'postedBy': {'firstName': 'Hotel', 'lastName': 'Buyer'},
  'product': 'Tomatoes',
  'category': null,
  'unit': 'kg',
  'period': 'WEEKLY',
  'periodStart': '2030-03-04',
  'periodEnd': '2030-03-10',
  'dueDate': null,
  'quantity': 100,
  'supplied': 0,
  'arranged': 40,
  'remaining': 60,
  'fulfillment': 'AT_ONCE',
  'portions': <Object?>[],
  'notes': null,
  'status': status,
  'events': <Object?>[],
  'publishedAt': '2030-03-01T04:00:00.000Z',
  'closedAt': null,
  'updatedAt': '2030-03-01T04:00:00.000Z',
});

Supply testSupply({String name = 'Nimal Silva', String status = 'AGREED'}) =>
    Supply.fromJson({
      'id': 'supply-1',
      'demandId': 'demand-1',
      'portionId': null,
      'portionDueDate': null,
      'productId': 'product-1',
      'product': 'Tomatoes',
      'unit': 'kg',
      'demandPeriod': 'WEEKLY',
      'demandPeriodStart': '2030-03-04',
      'demandPeriodEnd': '2030-03-10',
      'supplierName': name,
      'supplierId': null,
      'date': '2030-03-06',
      'quantity': 40,
      'unitPrice': 120,
      'notes': null,
      'status': status,
      'consumptionRecordId': null,
      'requestId': null,
      'createdAt': '2030-03-02T04:00:00.000Z',
    });

Product testProduct({String id = 'product-1', String name = 'Tomatoes'}) =>
    Product.fromJson({
      'id': id,
      'name': name,
      'unit': 'kg',
      'description': null,
      'category': null,
      'createdAt': '2030-01-01T00:00:00.000Z',
    });
