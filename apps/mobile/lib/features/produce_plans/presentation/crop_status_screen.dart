import 'dart:async';

import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/format/parse_decimal.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/action_scaffold.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/confirm_sheet.dart';
import 'package:agrisync/core/widgets/date_field.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/labeled_field.dart';
import 'package:agrisync/core/widgets/number_field.dart';
import 'package:agrisync/features/produce_plans/application/produce_plans_controller.dart';
import 'package:agrisync/features/produce_plans/presentation/widgets/crop_text.dart';
import 'package:agrisync/features/produce_plans/presentation/widgets/plan_loader.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Saying where a crop is now, which includes recording its harvest.
class CropStatusScreen extends StatelessWidget {
  const CropStatusScreen({required this.id, super.key});

  final String id;

  @override
  Widget build(BuildContext context) =>
      PlanLoader(id: id, builder: (context, plan) => _StatusForm(plan));
}

class _StatusForm extends ConsumerStatefulWidget {
  const _StatusForm(this.plan);

  final ProducePlan plan;

  @override
  ConsumerState<_StatusForm> createState() => _StatusFormState();
}

class _StatusFormState extends ConsumerState<_StatusForm> {
  static const _statuses = [
    ProducePlanStatus.planned,
    ProducePlanStatus.planted,
    ProducePlanStatus.growing,
    ProducePlanStatus.harvested,
    ProducePlanStatus.failed,
  ];

  final _quantity = TextEditingController();
  final _note = TextEditingController();
  late ProducePlanStatus _status;
  var _day = DateUtils.dateOnly(DateTime.now());
  var _quantityMissing = false;

  ProducePlan get _plan => widget.plan;

  @override
  void initState() {
    super.initState();
    // The likeliest next step.
    _status = switch (_plan.status) {
      ProducePlanStatus.planned => ProducePlanStatus.planted,
      ProducePlanStatus.growing => ProducePlanStatus.harvested,
      _ => ProducePlanStatus.growing,
    };
    final expected = _plan.expectedQuantity;
    _quantity.text = expected == expected.roundToDouble()
        ? '${expected.round()}'
        : '$expected';
  }

  @override
  void dispose() {
    _quantity.dispose();
    _note.dispose();
    super.dispose();
  }

  bool get _harvesting => _status == ProducePlanStatus.harvested;

  bool get _dated => _harvesting || _status == ProducePlanStatus.planted;

  Future<void> _save() async {
    final l10n = AppLocalizations.of(context);
    final quantity = parseDecimal(_quantity.text);
    setState(() => _quantityMissing = _harvesting && quantity == null);
    if (_quantityMissing) return;
    FocusScope.of(context).unfocus();

    if (_status == ProducePlanStatus.failed && !await _confirmFailed()) {
      return;
    }
    if (!mounted) return;

    final messenger = ScaffoldMessenger.of(context);
    final controller = ref.read(cropStatusControllerProvider.notifier);
    final note = _note.text.trim();
    UpdateProducePlanStatusRequest request({bool? confirmShortfall}) =>
        UpdateProducePlanStatusRequest(
          status: _status,
          note: note.isEmpty ? null : note,
          date: _dated ? dayToApi(_day) : null,
          harvestedQuantity: _harvesting ? quantity : null,
          confirmShortfall: confirmShortfall,
        );

    var outcome = await controller.save(_plan.id, request());
    if (outcome case StatusNeedsConfirmation(:final question)) {
      if (!mounted) return;
      final confirmed = await showConfirmSheet(
        context,
        title: l10n.shortHarvestTitle,
        facts: question.messages(l10n),
        confirmLabel: l10n.recordHarvest,
      );
      if (!confirmed || !mounted) return;
      outcome = await controller.save(
        _plan.id,
        request(confirmShortfall: true),
      );
    }
    if (outcome case StatusSaved(:final plan)) {
      final lot = plan.lot;
      messenger.showSnackBar(
        SnackBar(
          content: Text(
            lot == null
                ? l10n.cropUpdated
                : l10n.harvestRecorded(lot: lot.code),
          ),
        ),
      );
      if (mounted) context.pop();
    }
  }

  Future<bool> _confirmFailed() {
    final l10n = AppLocalizations.of(context);
    final onMarket = _plan.offers.any(
      (offer) => offer.status == ProducePlanOfferStatus.open,
    );
    return showConfirmSheet(
      context,
      title: l10n.markFailedTitle,
      facts: [
        l10n.markFailedFact(product: _plan.product),
        if (onMarket) l10n.markFailedOffers,
        if (_plan.committed > 0)
          l10n.markFailedSold(
            quantity: context.format.quantity(_plan.committed, _plan.unit),
          ),
      ],
      confirmLabel: l10n.markFailed,
      danger: true,
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final send = ref.watch(cropStatusControllerProvider);
    final enabled = !send.busy;
    final over = _plan.status == ProducePlanStatus.harvested;
    final muted = AppText.small.copyWith(color: context.colors.textMuted);
    final today = DateUtils.dateOnly(DateTime.now());

    return ActionScaffold(
      title: l10n.updateCrop,
      actions: [
        if (!over)
          AppButton.primary(
            label: _harvesting ? l10n.recordHarvest : l10n.saveStatus,
            busy: send.busy,
            onPressed: () => unawaited(_save()),
          ),
      ],
      children: [
        Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: Space.lg,
          children: [
            FormErrors(
              messages: _quantityMissing
                  ? [l10n.enterHarvested]
                  : send.failure?.messages(l10n) ?? const [],
            ),
            Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: Space.xs,
              children: [
                Text(_plan.product, style: AppText.heading),
                Text(
                  l10n.cropNow(status: cropStatusLabel(l10n, _plan.status)),
                  style: muted,
                ),
              ],
            ),
            if (over)
              Text(l10n.cropIsHarvested, style: AppText.body)
            else ...[
              RadioGroup<ProducePlanStatus>(
                groupValue: _status,
                onChanged: (status) =>
                    setState(() => _status = status ?? _status),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    for (final status in _statuses)
                      if (status != _plan.status)
                        RadioListTile<ProducePlanStatus>(
                          value: status,
                          enabled: enabled,
                          contentPadding: EdgeInsets.zero,
                          title: Text(
                            cropStatusLabel(l10n, status),
                            style: AppText.body,
                          ),
                        ),
                  ],
                ),
              ),
              if (_harvesting)
                NumberField.quantity(
                  label: l10n.harvestedQuantityLabel,
                  controller: _quantity,
                  unit: _plan.unit,
                  enabled: enabled,
                  textInputAction: TextInputAction.done,
                ),
              if (_dated)
                DateField(
                  label: _harvesting
                      ? l10n.harvestedOnLabel
                      : l10n.plantedOnLabel,
                  value: _day,
                  firstDate: DateTime(today.year - 1),
                  lastDate: DateTime(today.year + 1),
                  onChanged: (day) => setState(() => _day = day),
                ),
              LabeledField(
                label: l10n.noteLabel,
                optional: true,
                child: TextField(
                  controller: _note,
                  enabled: enabled,
                  maxLength: 200,
                  textCapitalization: TextCapitalization.sentences,
                  decoration: const InputDecoration(counterText: ''),
                ),
              ),
              if (_harvesting) ...[
                Text(l10n.harvestFact, style: muted),
                if (_plan.committed > 0)
                  Text(
                    l10n.harvestSoldFact(
                      quantity: format.quantity(_plan.committed, _plan.unit),
                    ),
                    style: muted,
                  ),
              ],
            ],
          ],
        ),
      ],
    );
  }
}
