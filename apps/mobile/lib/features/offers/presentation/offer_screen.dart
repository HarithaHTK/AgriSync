import 'dart:async';

import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/action_scaffold.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/audience_field.dart';
import 'package:agrisync/core/widgets/confirm_sheet.dart';
import 'package:agrisync/core/widgets/detail_header.dart';
import 'package:agrisync/core/widgets/detail_row.dart';
import 'package:agrisync/core/widgets/fact_panel.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/offer_dates.dart';
import 'package:agrisync/core/widgets/publish_sheet.dart';
import 'package:agrisync/core/widgets/row_group.dart';
import 'package:agrisync/core/widgets/section.dart';
import 'package:agrisync/features/offers/application/offers_controller.dart';
import 'package:agrisync/features/offers/presentation/widgets/offer_loader.dart';
import 'package:agrisync/features/offers/presentation/widgets/offer_text.dart';
import 'package:agrisync/features/requests/application/received_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// One of your offers, with the ways to change it.
class OfferScreen extends StatelessWidget {
  const OfferScreen({required this.id, super.key});

  final String id;

  @override
  Widget build(BuildContext context) =>
      OfferLoader(id: id, builder: (context, offer) => _Offer(offer));
}

class _Offer extends ConsumerWidget {
  const _Offer(this.offer);

  final ProduceOffer offer;

  Future<void> _send(
    BuildContext context,
    WidgetRef ref,
    UpdateProduceOfferRequest request,
    String done,
  ) async {
    final messenger = ScaffoldMessenger.of(context);
    final saved = await ref
        .read(offerUpdateControllerProvider.notifier)
        .save(offer.id, request);
    if (saved) messenger.showSnackBar(SnackBar(content: Text(done)));
  }

  /// What the person is putting on sale.
  String _summary(BuildContext context) {
    final format = context.format;
    return AppLocalizations.of(context).offerFact(
      quantity: format.quantity(offer.available, offer.unit),
      product: offer.product,
      price: format.unitPrice(offer.unitPrice, offer.unit),
    );
  }

  Future<void> _publish(BuildContext context, WidgetRef ref) async {
    final l10n = AppLocalizations.of(context);
    final audience = await showPublishSheet(
      context,
      facts: [_summary(context)],
    );
    if (audience == null || !context.mounted) return;
    await _send(
      context,
      ref,
      UpdateProduceOfferRequest(
        status: MarketOfferStatus.open,
        visibleTo: audience,
      ),
      l10n.offerAdded,
    );
  }

  Future<void> _reopen(BuildContext context, WidgetRef ref) async {
    final l10n = AppLocalizations.of(context);
    final confirmed = await showConfirmSheet(
      context,
      title: l10n.reopenTitle,
      facts: [_summary(context)],
      confirmLabel: l10n.reopenOffer,
    );
    if (!confirmed || !context.mounted) return;
    await _send(
      context,
      ref,
      const UpdateProduceOfferRequest(status: MarketOfferStatus.open),
      l10n.offerReopened,
    );
  }

  Future<void> _close(BuildContext context, WidgetRef ref) async {
    final l10n = AppLocalizations.of(context);
    final pending = offer.pendingRequests.toInt();
    final confirmed = await showConfirmSheet(
      context,
      title: l10n.closeOfferTitle,
      facts: [
        l10n.closeOfferFact(product: offer.product),
        if (pending > 0) l10n.closeOfferPending(count: pending),
        if (offer.taken > 0)
          l10n.closeOfferTaken(
            quantity: context.format.quantity(offer.taken, offer.unit),
          ),
      ],
      confirmLabel: l10n.closeOffer,
      danger: true,
    );
    if (!confirmed || !context.mounted) return;
    await _send(
      context,
      ref,
      const UpdateProduceOfferRequest(status: MarketOfferStatus.closed),
      l10n.offerClosedDone,
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final send = ref.watch(offerUpdateControllerProvider);
    final draft = offer.status == ProduceOfferStatus.draft;
    final open = offer.status == ProduceOfferStatus.open;
    final closed = offer.status == ProduceOfferStatus.closed;
    final pending = offer.pendingRequests.toInt();
    final cropOver = offerCropOver(offer);
    String quantity(num value) => format.quantity(value, offer.unit);

    // Why it can't go (back) on the market as it is.
    final String? blocked;
    if (open) {
      blocked = null;
    } else if (cropOver) {
      blocked = l10n.offerCropOver;
    } else if (offer.expired) {
      blocked = l10n.offerPastLastDay;
    } else if (offer.available <= 0) {
      blocked = l10n.offerNothingLeft;
    } else {
      blocked = null;
    }

    void edit() => unawaited(context.push('/offers/${offer.id}/edit'));
    final main = blocked != null || open
        ? null
        : draft
        ? AppButton.primary(
            label: l10n.addToMarket,
            busy: send.busy,
            onPressed: () => unawaited(_publish(context, ref)),
          )
        : closed
        ? AppButton.primary(
            label: l10n.reopenOffer,
            busy: send.busy,
            onPressed: () => unawaited(_reopen(context, ref)),
          )
        : null;

    return ActionScaffold(
      title: l10n.detailOffer,
      actions: [
        ?main,
        if (main == null)
          AppButton.primary(
            label: l10n.editOffer,
            onPressed: send.busy ? null : edit,
          )
        else
          AppButton.secondary(
            label: l10n.editOffer,
            onPressed: send.busy ? null : edit,
          ),
        if (open)
          AppButton.danger(
            label: l10n.closeOffer,
            busy: send.busy,
            onPressed: () => unawaited(_close(context, ref)),
          ),
      ],
      children: [
        if (send.failure case final failure?) ...[
          FormErrors(messages: failure.messages(l10n)),
          const SizedBox(height: Space.lg),
        ],
        DetailHeader(
          title: offer.product,
          figure: l10n.quantityLeft(quantity: quantity(offer.available)),
          status: [offerChip(l10n, offer)],
        ),
        if (blocked != null) ...[
          const SizedBox(height: Space.md),
          Text(blocked, style: AppText.body),
        ],
        const SizedBox(height: Space.lg),
        FactPanel(
          children: [
            DetailRow(
              label: l10n.priceLabel,
              value: format.unitPrice(offer.unitPrice, offer.unit),
            ),
            DetailRow(
              label: l10n.offeredLabel,
              value: quantity(offer.quantity),
            ),
            if (offer.taken > 0)
              DetailRow(label: l10n.takenLabel, value: quantity(offer.taken)),
            DetailRow(
              label: l10n.availableLabel,
              value: offerDates(context, offer),
            ),
            if (offer.plan case final plan? when !cropOver)
              DetailRow(
                label: l10n.harvestLabel,
                value: format.day(parseDay(plan.harvestFrom)),
              ),
            if (offer.fromLot case final lot?)
              DetailRow(label: l10n.stockLotLabel, value: lot.code),
            if (offer.location case final value? when value.isNotEmpty)
              DetailRow(label: l10n.locationLabel, value: value),
            if (!draft && offer.visibleTo.isNotEmpty)
              DetailRow(
                label: l10n.seenByLabel,
                value: [
                  for (final role in offer.visibleTo)
                    marketRoleLabel(l10n, role),
                ].join(', '),
              ),
          ],
        ),
        if (offer.notes case final notes? when notes.isNotEmpty)
          Section(
            title: l10n.notesLabel,
            children: [Text(notes, style: AppText.body)],
          ),
        if (pending > 0)
          Section(
            title: l10n.requestsAwaitingYou(count: pending),
            children: [
              // Answered on their own screen.
              RowGroup(
                inset: false,
                children: [
                  for (final request in offer.requests)
                    if (request.status == OfferRequestStatus.pending)
                      ListRow(
                        title:
                            '${request.requester.firstName} '
                            '${request.requester.lastName}',
                        fact: l10n.quantityAtPrice(
                          quantity: quantity(request.quantity),
                          price: format.unitPrice(
                            request.unitPrice,
                            request.unit,
                          ),
                        ),
                        lines: [
                          l10n.deliveryOn(
                            day: format.day(parseDay(request.date)),
                          ),
                        ],
                        onTap: () {
                          // This request may be newer than the list there.
                          invalidateReceived(ref.invalidate);
                          unawaited(context.push('/received/${request.id}'));
                        },
                      ),
                ],
              ),
            ],
          ),
      ],
    );
  }
}
