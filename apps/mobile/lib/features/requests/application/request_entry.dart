import 'package:agrisync/core/api/generated/agri_sync_api.dart';

/// A request of either kind, sent or received, so that both fit in one list.
sealed class RequestEntry {
  const RequestEntry();

  String get id;

  /// As the API sends it, such as `PENDING`.
  String get status;

  String get product;
  String get unit;
  num get quantity;
  num get unitPrice;

  /// The delivery day.
  String get date;

  /// Who decides on it.
  String get otherName;

  /// Who sent it.
  String get requesterName;

  /// Whether the server says accepting it would take more than there is.
  bool get overLimit;

  String? get portionDueDate;
  String? get notes;
  String? get rejectReason;

  /// Where your part of their order stands, if there is one.
  String? get pieceStatus;

  DateTime get createdAt;

  bool get isPending => status == 'PENDING';
}

/// You offered to supply something.
final class SupplyEntry extends RequestEntry {
  const SupplyEntry(this.request);

  final SupplyRequest request;

  @override
  String get id => request.id;
  @override
  String get status => request.status.toJson();
  @override
  String get product => request.product;
  @override
  String get unit => request.unit;
  @override
  num get quantity => request.quantity;
  @override
  num get unitPrice => request.unitPrice;
  @override
  String get date => request.date;
  @override
  String get otherName =>
      '${request.buyer.firstName} ${request.buyer.lastName}';
  @override
  String get requesterName =>
      '${request.seller.firstName} ${request.seller.lastName}';
  @override
  bool get overLimit => request.overCommits;
  @override
  String? get portionDueDate => request.portionDueDate;
  @override
  String? get notes => request.notes;
  @override
  String? get rejectReason => request.rejectReason;
  @override
  String? get pieceStatus => request.pieceStatus?.toJson();
  @override
  DateTime get createdAt => request.createdAt;
}

/// You asked for part of someone's offer.
final class OfferEntry extends RequestEntry {
  const OfferEntry(this.request);

  final OfferRequest request;

  @override
  String get id => request.id;
  @override
  String get status => request.status.toJson();
  @override
  String get product => request.product;
  @override
  String get unit => request.unit;
  @override
  num get quantity => request.quantity;
  @override
  num get unitPrice => request.unitPrice;
  @override
  String get date => request.date;
  @override
  String get otherName =>
      '${request.poster.firstName} ${request.poster.lastName}';
  @override
  String get requesterName =>
      '${request.requester.firstName} ${request.requester.lastName}';
  @override
  bool get overLimit => request.exceedsAvailable;
  @override
  String? get portionDueDate => request.portionDueDate;
  @override
  String? get notes => request.notes;
  @override
  String? get rejectReason => request.rejectReason;
  @override
  String? get pieceStatus => request.pieceStatus?.toJson();
  @override
  DateTime get createdAt => request.createdAt;
}
