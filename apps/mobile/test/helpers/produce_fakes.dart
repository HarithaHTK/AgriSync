import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/features/produce_plans/data/produce_plans_repository.dart';
import 'package:mocktail/mocktail.dart';

class MockProducePlansRepository extends Mock
    implements ProducePlansRepository {}

ProducePlan testPlan({
  String id = 'plan-1',
  String product = 'Tomatoes',
  String status = 'GROWING',
  String harvestFrom = '2030-03-04',
  num committed = 0,
  String? risk,
  num? harvestedQuantity,
  String? lot,
  bool onMarket = false,
}) => ProducePlan.fromJson({
  'id': id,
  'productId': null,
  'product': product,
  'category': null,
  'unit': 'kg',
  'expectedQuantity': 500,
  'plantingDate': null,
  'harvestFrom': harvestFrom,
  'harvestUntil': null,
  'location': 'North field',
  'notes': null,
  'status': status,
  'statusNote': null,
  'statusUpdatedAt': null,
  'harvestedQuantity': harvestedQuantity,
  'harvestedAt': harvestedQuantity == null ? null : '2030-03-05',
  'lot': lot == null ? null : {'id': 'lot-1', 'code': lot},
  'committed': committed,
  'risk': risk,
  'offers': [
    if (onMarket)
      {
        'id': 'offer-1',
        'status': 'OPEN',
        'quantity': 300,
        'unitPrice': 90,
        'available': 200,
        'taken': 100,
        'pendingRequests': 2,
      },
  ],
  'createdAt': '2030-01-01T00:00:00.000Z',
  'updatedAt': '2030-01-01T00:00:00.000Z',
});
