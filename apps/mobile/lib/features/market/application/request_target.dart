import 'package:agrisync/core/api/generated/agri_sync_api.dart';

/// What produce from the market can be requested for.
sealed class RequestTarget {
  const RequestTarget();

  /// Tells the choices apart.
  String get key;

  /// The product wanted, or null when any will do.
  String? get product;

  /// How much the server says is still missing, or null when there's no limit.
  num? get needed;

  /// The day it's wanted, or null.
  String? get day;

  String? get orderId => null;
  String? get demandId => null;
  String? get portionId => null;

  /// Whether a request was sent for this.
  bool isFor(OfferRequest request);
}

/// One of your orders that still lacks a supplier.
final class OrderTarget extends RequestTarget {
  const OrderTarget(this.order);

  final SellerOrder order;

  @override
  String get key => order.id;
  @override
  String get product => order.product;
  @override
  num get needed => order.unassigned;
  @override
  String get day => order.date;
  @override
  String get orderId => order.id;
  @override
  bool isFor(OfferRequest request) => request.orderId == order.id;
}

/// Your own stock.
final class StockTarget extends RequestTarget {
  const StockTarget();

  @override
  String get key => 'stock';
  @override
  String? get product => null;
  @override
  num? get needed => null;
  @override
  String? get day => null;
  @override
  bool isFor(OfferRequest request) =>
      request.purpose == OfferRequestPurpose.stock;
}

/// One of a buyer's demands, or one portion of it.
final class DemandTarget extends RequestTarget {
  const DemandTarget(this.demand, [this.portion]);

  final Demand demand;
  final DemandPortion? portion;

  @override
  String get key => portion?.id ?? demand.id;
  @override
  String get product => demand.product;
  @override
  num get needed => portion?.notArranged ?? demand.notArranged;
  @override
  String get day => portion?.dueDate ?? demand.periodStart;
  @override
  String get demandId => demand.id;
  @override
  String? get portionId => portion?.id;
  @override
  bool isFor(OfferRequest request) =>
      request.demandId == demand.id && request.portionId == portion?.id;
}
