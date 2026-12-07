import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/features/market/data/market_repository.dart';
import 'package:mocktail/mocktail.dart';

class MockMarketRepository extends Mock implements MarketRepository {}

FeedPost testNeed({
  String id = 'post-1',
  String product = 'Tomatoes',
  num remaining = 80,
  FeedPostSource source = FeedPostSource.buyer,
  String? dueDate = '2030-03-04',
  List<FeedPostPortion> portions = const [],
}) => FeedPost(
  id: id,
  source: source,
  visibleTo: const [MarketRole.supplier, MarketRole.seller],
  demandId: 'demand-1',
  orderId: null,
  postedBy: const FeedPostAuthor(firstName: 'Nimal', lastName: 'Perera'),
  dueDate: dueDate,
  product: product,
  category: 'Vegetables',
  period: ConsumptionPeriod.weekly,
  periodStart: '2030-03-04',
  periodEnd: '2030-03-10',
  unit: 'kg',
  fulfillment: portions.isEmpty
      ? DemandFulfillment.atOnce
      : DemandFulfillment.portions,
  notes: 'Grade A',
  quantity: 200,
  supplied: 0,
  arranged: 200 - remaining,
  remaining: remaining,
  portions: portions,
  status: FeedPostStatus.open,
  closedAt: null,
  publishedAt: DateTime.utc(2030),
  updatedAt: DateTime.utc(2030),
  events: const [],
);

SupplyRequest testRequest({String postId = 'post-1', String? portionId}) =>
    SupplyRequest.fromJson({
      'id': 'request-1',
      'status': 'PENDING',
      'sellerId': 'user-1',
      'seller': {'firstName': 'Jane', 'lastName': 'Farmer'},
      'requesterRole': 'SUPPLIER',
      'buyer': {'firstName': 'Nimal', 'lastName': 'Perera'},
      'recipientRole': 'BUYER',
      'targetOrderId': null,
      'pieceId': null,
      'pieceStatus': null,
      'postId': postId,
      'postStatus': 'OPEN',
      'demandId': 'demand-1',
      'portionId': portionId,
      'portionDueDate': null,
      'product': 'Tomatoes',
      'unit': 'kg',
      'period': 'WEEKLY',
      'periodStart': '2030-03-04',
      'periodEnd': '2030-03-10',
      'quantity': 30,
      'unitPrice': 90,
      'date': '2030-03-04',
      'notes': null,
      'rejectReason': null,
      'supplyId': null,
      'orderId': null,
      'offerId': null,
      'overCommits': false,
      'decidedAt': null,
      'createdAt': '2030-01-01T00:00:00.000Z',
    });
