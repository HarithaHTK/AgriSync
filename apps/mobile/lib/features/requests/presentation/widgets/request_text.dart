import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:agrisync/features/requests/application/request_entry.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter/widgets.dart';

/// "30 kg at Rs. 90.00 per kg".
String requestAmount(BuildContext context, RequestEntry request) =>
    AppLocalizations.of(context).quantityAtPrice(
      quantity: context.format.quantity(request.quantity, request.unit),
      price: context.format.unitPrice(request.unitPrice, request.unit),
    );

/// The warning on a deal whose crop failed or came in short, or null.
({StatusChip chip, String explanation})? cropRisk(
  AppLocalizations l10n,
  RequestEntry request,
) {
  if (request is! OfferEntry) return null;
  final risk = request.request.planRisk;
  if (risk == null) return null;
  final (label, explanation) = switch (risk) {
    OfferRequestPlanRisk.failed => (l10n.cropFailed, l10n.cropFailedHelp),
    OfferRequestPlanRisk.shortfall => (
      l10n.harvestShort,
      l10n.harvestShortHelp,
    ),
    _ => (l10n.dealAtRisk, l10n.dealAtRiskHelp),
  };
  return (
    chip: StatusChip(label: label, tone: StatusTone.danger),
    explanation: explanation,
  );
}

/// What the status means for you, or null when there is nothing to add.
String? statusNote(AppLocalizations l10n, RequestEntry request) =>
    switch ((request.status, request)) {
      ('ACCEPTED', SupplyEntry(request: final r)) =>
        r.targetOrderId != null || r.pieceId != null
            ? l10n.acceptedOntoOrder
            : l10n.acceptedAsOrder,
      ('ACCEPTED', OfferEntry(request: final r)) => switch (r.purpose) {
        OfferRequestPurpose.demand => l10n.acceptedIntoSupplies,
        OfferRequestPurpose.order => l10n.acceptedIntoOrder,
        OfferRequestPurpose.stock => l10n.acceptedIntoStock,
        _ => null,
      },
      ('REJECTED', _) => l10n.theyRejected,
      ('WITHDRAWN', _) => l10n.youWithdrew,
      ('CANCELLED', SupplyEntry(request: final r))
          when r.recipientRole != SupplyRecipientRole.buyer =>
        l10n.cancelledOrderClosed,
      ('CANCELLED', SupplyEntry(request: final r)) =>
        r.demandId != null ? l10n.cancelledNotShared : l10n.cancelledDemandGone,
      ('CANCELLED', _) => l10n.cancelledGeneric,
      ('PENDING', SupplyEntry(request: final r))
          when r.postStatus == SupplyRequestPostStatus.closed =>
        l10n.postSinceClosed,
      _ => null,
    };

/// Where your part of an order stands, in words.
String pieceStatusLabel(AppLocalizations l10n, String status) =>
    switch (status) {
      'PENDING' => l10n.piecePending,
      'CONFIRMED' => l10n.pieceConfirmed,
      'RECEIVED' => l10n.pieceReceived,
      'CANCELLED' => l10n.requestCancelled,
      _ => status,
    };

/// "Nimal Perera offers 30 kg at Rs. 90.00 per kg", or "wants" for a request
/// on one of your offers.
String receivedSummary(BuildContext context, RequestEntry request) {
  final l10n = AppLocalizations.of(context);
  final amount = requestAmount(context, request);
  return switch (request) {
    SupplyEntry() => l10n.theyOffer(
      name: request.requesterName,
      amount: amount,
    ),
    OfferEntry() => l10n.theyWant(name: request.requesterName, amount: amount),
  };
}

/// What accepting will do.
String acceptResult(AppLocalizations l10n, RequestEntry request) =>
    switch (request) {
      SupplyEntry(request: final r)
          when r.recipientRole != SupplyRecipientRole.buyer =>
        l10n.acceptAddsSupplier,
      SupplyEntry() => l10n.acceptAddsSupply,
      OfferEntry(request: final r)
          when r.purpose == OfferRequestPurpose.stock =>
        l10n.acceptSellsStock,
      OfferEntry() => l10n.acceptMakesOrder,
    };

/// Why accepting would take more than there is, as the server flagged it.
String overLimitWarning(AppLocalizations l10n, RequestEntry request) =>
    switch (request) {
      SupplyEntry(request: final r)
          when r.recipientRole != SupplyRecipientRole.buyer =>
        l10n.overOrder,
      SupplyEntry() => l10n.overDemand,
      OfferEntry() => l10n.overOffer,
    };

/// What the status of a request you received means, or null.
String? receivedNote(AppLocalizations l10n, RequestEntry request) =>
    switch (request.status) {
      'ACCEPTED' => l10n.youAccepted,
      'REJECTED' => l10n.youRejected,
      'WITHDRAWN' => l10n.theyWithdrew,
      'CANCELLED' => l10n.cancelledGeneric,
      _ => null,
    };
