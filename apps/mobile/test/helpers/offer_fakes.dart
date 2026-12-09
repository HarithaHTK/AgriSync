import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/features/offers/data/offers_repository.dart';
import 'package:mocktail/mocktail.dart';

class MockOffersRepository extends Mock implements OffersRepository {}

ProduceOffer testOffer({
  String id = 'offer-1',
  String product = 'Tomatoes',
  String status = 'OPEN',
  num quantity = 300,
  num taken = 0,
  num? available,
  bool expired = false,
  int pending = 0,
  String? planStatus,
  String? lot,
  String? availableUntil,
  String posterRole = 'SUPPLIER',
}) => ProduceOffer.fromJson({
  'id': id,
  'posterId': 'user-1',
  'postedBy': {'firstName': 'Jane', 'lastName': 'Farmer'},
  'posterRole': posterRole,
  'product': product,
  'category': null,
  'unit': 'kg',
  'quantity': quantity,
  'unitPrice': 90,
  'availableFrom': '2030-03-04',
  'availableUntil': availableUntil,
  'location': 'Dambulla',
  'notes': null,
  'taken': taken,
  'available': available ?? quantity - taken,
  'status': status,
  'visibleTo': status == 'DRAFT' ? <String>[] : ['BUYER', 'SELLER'],
  'expired': expired,
  'pendingRequests': pending,
  'requests': <Object>[],
  'fromLot': lot == null ? null : {'id': 'lot-1', 'code': lot},
  'producePlanId': planStatus == null ? null : 'plan-1',
  'plan': planStatus == null
      ? null
      : {
          'status': planStatus,
          'harvestFrom': '2030-03-04',
          'harvestUntil': null,
          'expectedQuantity': 500,
        },
  'upcoming': false,
  'closedAt': null,
  'createdAt': '2030-01-01T00:00:00.000Z',
  'updatedAt': '2030-01-01T00:00:00.000Z',
});
