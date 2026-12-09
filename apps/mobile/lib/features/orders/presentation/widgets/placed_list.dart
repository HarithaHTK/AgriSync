import 'dart:async';

import 'package:agrisync/app/destinations.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/widgets/async_list.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/piece_status_chip.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:agrisync/features/requests/application/request_entry.dart';
import 'package:agrisync/features/requests/application/requests_controller.dart';
import 'package:agrisync/features/requests/presentation/widgets/request_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// What you bought on the market: your requests on others' stock and produce
/// that were accepted. Orders' Placed by me tab, as on the web portal.
final placedProvider = Provider<AsyncValue<List<OfferRequest>>>(
  (ref) => ref
      .watch(myOfferRequestsProvider)
      .whenData(
        (requests) => [
          ...requests.where(
            (request) => request.status == OfferRequestStatus.accepted,
          ),
        ],
      ),
);

class PlacedList extends ConsumerWidget {
  const PlacedList({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    return AsyncList<OfferRequest>(
      value: ref.watch(placedProvider),
      onRefresh: () => ref.refresh(myOfferRequestsProvider.future),
      empty: EmptyState(
        icon: Destination.orders.icon,
        message: l10n.placedEmpty,
      ),
      itemBuilder: _row,
    );
  }

  Widget _row(BuildContext context, OfferRequest request) {
    final l10n = AppLocalizations.of(context);
    final entry = OfferEntry(request);
    return ListRow(
      title: request.product,
      status: _chip(l10n, request),
      fact: l10n.youBuy(amount: requestAmount(context, entry)),
      lines: [
        l10n.fromOnDay(
          name: entry.otherName,
          day: context.format.day(parseDay(request.date)),
        ),
      ],
      onTap: () => unawaited(context.push('/requests/${request.id}')),
    );
  }

  /// As the web portal shows it: for stock, whether it's on the market yet;
  /// for an order, where the supplier's part stands.
  StatusChip _chip(AppLocalizations l10n, OfferRequest request) {
    if (request.purpose == OfferRequestPurpose.stock) {
      return request.stockOfferId == null
          ? StatusChip(label: l10n.placedForStock, tone: StatusTone.info)
          : StatusChip(label: l10n.placedListed, tone: StatusTone.success);
    }
    if (request.pieceStatus case final piece?) {
      return pieceStatusChip(l10n, piece.toJson());
    }
    return StatusChip(label: l10n.placedRemoved, tone: StatusTone.neutral);
  }
}
