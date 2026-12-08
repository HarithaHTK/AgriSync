import 'dart:async';

import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/action_scaffold.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/detail_header.dart';
import 'package:agrisync/core/widgets/detail_row.dart';
import 'package:agrisync/core/widgets/fact_panel.dart';
import 'package:agrisync/core/widgets/lot_state_chip.dart';
import 'package:agrisync/core/widgets/section.dart';
import 'package:agrisync/features/stock/presentation/widgets/lot_loader.dart';
import 'package:agrisync/features/stock/presentation/widgets/lot_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// One lot: what's left, its inspection, and what has left it.
class LotScreen extends StatelessWidget {
  const LotScreen({required this.id, super.key});

  final String id;

  @override
  Widget build(BuildContext context) =>
      LotLoader(id: id, builder: (context, lot) => _Lot(lot));
}

class _Lot extends StatelessWidget {
  const _Lot(this.lot);

  final StockLot lot;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final inspected = lot.state != StockLotState.awaitingInspection;
    final expired = lot.state == StockLotState.expired;
    // Stock set aside for the market and unsold is still here to discard.
    final holding = lot.remaining > 0 || lot.onMarket > 0;
    final inStock = lot.remaining > 0;
    String quantity(num value) => format.quantity(value, lot.unit);
    String day(String value) => format.day(parseDay(value));
    void open(String screen) =>
        unawaited(context.push('/stocks/${lot.id}/$screen'));

    final help = switch (lot.state) {
      StockLotState.awaitingInspection => l10n.lotInspectFirst,
      StockLotState.expired => l10n.lotExpiredHelp,
      StockLotState.depleted => l10n.lotNothingLeft,
      _ => null,
    };

    return ActionScaffold(
      title: l10n.detailLot,
      actions: [
        if (inStock && !inspected)
          AppButton.primary(
            label: l10n.inspectLot,
            onPressed: () => open('inspect'),
          ),
        if (inStock && inspected && !expired)
          AppButton.primary(
            label: l10n.sellStock,
            onPressed: () => open('sell'),
          ),
        if (holding)
          AppButton.danger(
            label: l10n.discardStock,
            onPressed: () => open('discard'),
          ),
      ],
      children: [
        DetailHeader(
          title: lot.product,
          figure: l10n.quantityLeft(quantity: quantity(lot.remaining)),
          status: [lotStateChip(l10n, lot.state)],
        ),
        if (help != null) ...[
          const SizedBox(height: Space.md),
          Text(help, style: AppText.body),
        ],
        const SizedBox(height: Space.lg),
        FactPanel(
          children: [
            DetailRow(label: l10n.lotCodeLabel, value: lot.code),
            DetailRow(
              label: l10n.deliveredLabel,
              value: quantity(lot.quantity),
            ),
            if (lot.onMarket > 0)
              DetailRow(label: l10n.onTheMarket, value: quantity(lot.onMarket)),
            DetailRow(label: l10n.fromLabel, value: lot.supplierName),
            DetailRow(label: l10n.stockedLabel, value: day(lot.stockedAt)),
            if (lot.quality case final value?)
              DetailRow(
                label: l10n.qualityLabelText,
                value: qualityLabel(l10n, value.toJson()),
              ),
            if (lot.bestBefore case final value?)
              DetailRow(label: l10n.bestBeforeLabel, value: day(value)),
            if (lot.sellFrom case final value?)
              DetailRow(label: l10n.sellFromLabel, value: day(value)),
            if (lot.storageLocation case final value? when value.isNotEmpty)
              DetailRow(label: l10n.storageLabel, value: value),
            if (lot.temperatureC case final value?)
              DetailRow(
                label: l10n.temperatureLabel,
                value: format.quantity(value, l10n.celsius),
              ),
            if (lot.moisturePct case final value?)
              DetailRow(
                label: l10n.moistureLabel,
                value: format.quantity(value, l10n.percent),
              ),
            if (lot.inspectedBy case final value? when value.isNotEmpty)
              DetailRow(label: l10n.checkedByLabel, value: value),
          ],
        ),
        // A mistake in the check can be put right.
        if (inspected && holding)
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: TextButton(
              style: TextButton.styleFrom(padding: EdgeInsets.zero),
              onPressed: () => open('inspect'),
              child: Text(l10n.changeInspection),
            ),
          ),
        if (lot.notes case final notes? when notes.isNotEmpty)
          Section(
            title: l10n.notesLabel,
            children: [Text(notes, style: AppText.body)],
          ),
        if (lot.releases.isNotEmpty)
          Section(
            title: l10n.lotHistory,
            children: [
              for (final release in lot.releases)
                Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      l10n.releaseLine(
                        what: releaseLabel(l10n, release.kind),
                        quantity: quantity(release.quantity),
                        when: format.timestamp(release.releasedAt),
                      ),
                      style: AppText.body,
                    ),
                    if (release.reason case final reason?
                        when reason.isNotEmpty)
                      Text(
                        reason,
                        style: AppText.small.copyWith(
                          color: context.colors.textMuted,
                        ),
                      ),
                  ],
                ),
            ],
          ),
      ],
    );
  }
}
