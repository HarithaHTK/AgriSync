import 'dart:async';

import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/action_scaffold.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/crop_text.dart';
import 'package:agrisync/core/widgets/detail_header.dart';
import 'package:agrisync/core/widgets/detail_row.dart';
import 'package:agrisync/core/widgets/fact_panel.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/row_group.dart';
import 'package:agrisync/core/widgets/section.dart';
import 'package:agrisync/features/produce_plans/presentation/widgets/plan_loader.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// One crop, with the way to say where it is now.
class CropScreen extends StatelessWidget {
  const CropScreen({required this.id, super.key});

  final String id;

  @override
  Widget build(BuildContext context) =>
      PlanLoader(id: id, builder: (context, plan) => _Crop(plan));
}

class _Crop extends StatelessWidget {
  const _Crop(this.plan);

  final ProducePlan plan;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final risk = cropRiskChip(l10n, plan);
    final harvested = plan.status == ProducePlanStatus.harvested;
    final growing =
        plan.status == ProducePlanStatus.planned ||
        plan.status == ProducePlanStatus.planted ||
        plan.status == ProducePlanStatus.growing;
    final onMarket = [
      for (final offer in plan.offers)
        if (offer.status == ProducePlanOfferStatus.open) offer,
    ];
    String quantity(num value) => format.quantity(value, plan.unit);
    String day(String value) => format.day(parseDay(value));

    return ActionScaffold(
      title: l10n.detailCrop,
      actions: [
        if (!harvested)
          AppButton.primary(
            label: l10n.updateCrop,
            onPressed: () =>
                unawaited(context.push('/produce/${plan.id}/status')),
          ),
        if (growing)
          AppButton.secondary(
            label: l10n.sellBeforeHarvest,
            onPressed: () =>
                unawaited(context.push('/produce/${plan.id}/sell')),
          ),
      ],
      children: [
        DetailHeader(
          title: plan.product,
          figure: switch (plan.harvestedQuantity) {
            final value? => l10n.quantityHarvested(quantity: quantity(value)),
            null => l10n.quantityExpected(
              quantity: quantity(plan.expectedQuantity),
            ),
          },
          status: [cropStatusChip(l10n, plan.status), ?risk],
        ),
        if (plan.statusNote case final note? when note.isNotEmpty) ...[
          const SizedBox(height: Space.sm),
          Text(note, style: AppText.body),
        ],
        if (risk != null) ...[
          const SizedBox(height: Space.md),
          Text(
            l10n.cropRiskHelp(quantity: quantity(plan.committed)),
            style: AppText.body,
          ),
        ],
        const SizedBox(height: Space.lg),
        // The other of the two is the large figure above.
        FactPanel(
          children: [
            if (plan.harvestedQuantity != null)
              DetailRow(
                label: l10n.expectedLabel,
                value: quantity(plan.expectedQuantity),
              ),
            if (plan.committed > 0)
              DetailRow(
                label: l10n.soldBeforeHarvestLabel,
                value: quantity(plan.committed),
              ),
            if (plan.plantingDate case final value?)
              DetailRow(label: l10n.plantingLabel, value: day(value)),
            if (plan.harvestedAt case final value?)
              DetailRow(label: l10n.harvestedOnLabel, value: day(value))
            else
              DetailRow(
                label: l10n.harvestLabel,
                value: harvestWindow(context, plan),
              ),
            if (plan.location case final value? when value.isNotEmpty)
              DetailRow(label: l10n.fieldLabel, value: value),
            if (plan.lot case final lot?)
              DetailRow(label: l10n.stockLotLabel, value: lot.code),
          ],
        ),
        if (plan.notes case final notes? when notes.isNotEmpty)
          Section(
            title: l10n.notesLabel,
            children: [Text(notes, style: AppText.body)],
          ),
        if (onMarket.isNotEmpty)
          Section(
            title: l10n.onTheMarket,
            children: [
              // Opens the offer, to change or close it.
              RowGroup(
                inset: false,
                children: [
                  for (final offer in onMarket)
                    ListRow(
                      title: l10n.offerSummary(
                        available: quantity(offer.available),
                        price: format.unitPrice(offer.unitPrice, plan.unit),
                        taken: quantity(offer.taken),
                      ),
                      lines: [
                        if (offer.pendingRequests > 0)
                          l10n.requestsAwaitingYou(
                            count: offer.pendingRequests.toInt(),
                          ),
                      ],
                      onTap: () =>
                          unawaited(context.push('/offers/${offer.id}')),
                    ),
                ],
              ),
            ],
          ),
        if (harvested)
          Padding(
            padding: const EdgeInsets.only(top: Space.xl),
            child: Text(
              l10n.cropIsHarvested,
              style: AppText.body.copyWith(color: context.colors.textMuted),
            ),
          ),
        if (plan.lot case final lot?)
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: TextButton(
              style: TextButton.styleFrom(padding: EdgeInsets.zero),
              onPressed: () => unawaited(context.push('/stocks/${lot.id}')),
              child: Text(l10n.openStock),
            ),
          ),
      ],
    );
  }
}
