import 'dart:async';

import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/parse_decimal.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/action_scaffold.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/confirm_sheet.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/labeled_field.dart';
import 'package:agrisync/core/widgets/number_field.dart';
import 'package:agrisync/features/stock/application/stock_controller.dart';
import 'package:agrisync/features/stock/presentation/widgets/lot_loader.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Throwing away some or all of a lot.
class DiscardLotScreen extends StatelessWidget {
  const DiscardLotScreen({required this.id, super.key});

  final String id;

  @override
  Widget build(BuildContext context) =>
      LotLoader(id: id, builder: (context, lot) => _DiscardForm(lot));
}

class _DiscardForm extends ConsumerStatefulWidget {
  const _DiscardForm(this.lot);

  final StockLot lot;

  @override
  ConsumerState<_DiscardForm> createState() => _DiscardFormState();
}

class _DiscardFormState extends ConsumerState<_DiscardForm> {
  final _quantity = TextEditingController();
  late final _reason = TextEditingController(
    text: widget.lot.state == StockLotState.expired
        ? AppLocalizations.of(context).lotPastBestBefore
        : '',
  );

  /// Everything, or part of what is in the lot.
  late bool _all =
      widget.lot.state == StockLotState.expired || widget.lot.remaining <= 0;

  /// What has to be filled in before there is anything to send.
  List<String> _missing = const [];

  StockLot get _lot => widget.lot;

  @override
  void dispose() {
    _quantity.dispose();
    _reason.dispose();
    super.dispose();
  }

  Future<void> _discard() async {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final quantity = parseDecimal(_quantity.text);
    final reason = _reason.text.trim();
    final missing = [
      if (!_all && quantity == null) l10n.enterDiscardQuantity,
      if (reason.isEmpty) l10n.enterDiscardReason,
    ];
    setState(() => _missing = missing);
    if (missing.isNotEmpty) return;
    FocusScope.of(context).unfocus();

    final messenger = ScaffoldMessenger.of(context);
    final controller = ref.read(lotControllerProvider.notifier);
    final confirmed = await showConfirmSheet(
      context,
      title: l10n.discardTitle,
      facts: [
        if (_all)
          l10n.discardAllFact(product: _lot.product, code: _lot.code)
        else
          l10n.discardFact(
            quantity: format.quantity(quantity!, _lot.unit),
            product: _lot.product,
            code: _lot.code,
          ),
        if (_all && _lot.onMarket > 0)
          l10n.discardMarketFact(
            quantity: format.quantity(_lot.onMarket, _lot.unit),
          ),
        l10n.cannotBeUndone,
      ],
      confirmLabel: l10n.discardStock,
      danger: true,
    );
    if (!confirmed) return;

    final saved = _all
        ? await controller.wasteAll(_lot.id, reason)
        : await controller.discard(
            _lot.id,
            DiscardStockRequest(quantity: quantity!, reason: reason),
          );
    if (!saved || !mounted) return;
    messenger.showSnackBar(SnackBar(content: Text(l10n.discarded)));
    context.pop();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final send = ref.watch(lotControllerProvider);
    final enabled = !send.busy;
    final muted = AppText.small.copyWith(color: context.colors.textMuted);

    return ActionScaffold(
      title: l10n.discardStock,
      actions: [
        AppButton.danger(
          label: l10n.discardStock,
          busy: send.busy,
          onPressed: () => unawaited(_discard()),
        ),
      ],
      children: [
        Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: Space.lg,
          children: [
            FormErrors(
              messages: _missing.isNotEmpty
                  ? _missing
                  : send.failure?.messages(l10n) ?? const [],
            ),
            Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: Space.xs,
              children: [
                Text(_lot.product, style: AppText.heading),
                Text(
                  l10n.quantityInLot(
                    quantity: format.quantity(_lot.remaining, _lot.unit),
                    code: _lot.code,
                  ),
                  style: muted,
                ),
              ],
            ),
            // With everything on the market, there is no part to take.
            if (_lot.remaining > 0)
              RadioGroup<bool>(
                groupValue: _all,
                onChanged: (all) => setState(() => _all = all ?? _all),
                child: Column(
                  children: [
                    for (final (value, label) in [
                      (false, l10n.discardPart),
                      (true, l10n.discardEverything),
                    ])
                      RadioListTile<bool>(
                        value: value,
                        enabled: enabled,
                        contentPadding: EdgeInsets.zero,
                        title: Text(label, style: AppText.body),
                      ),
                  ],
                ),
              ),
            if (!_all)
              NumberField.quantity(
                label: l10n.discardQuantityLabel,
                controller: _quantity,
                unit: _lot.unit,
                enabled: enabled,
              ),
            LabeledField(
              label: l10n.discardReasonLabel,
              child: TextField(
                controller: _reason,
                enabled: enabled,
                maxLength: 200,
                textCapitalization: TextCapitalization.sentences,
                decoration: const InputDecoration(counterText: ''),
              ),
            ),
          ],
        ),
      ],
    );
  }
}
