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
import 'package:agrisync/core/widgets/audience_field.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/labeled_field.dart';
import 'package:agrisync/core/widgets/number_field.dart';
import 'package:agrisync/features/stock/application/stock_controller.dart';
import 'package:agrisync/features/stock/presentation/widgets/lot_loader.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Putting stock from a lot on the market.
class SellLotScreen extends StatelessWidget {
  const SellLotScreen({required this.id, super.key});

  final String id;

  @override
  Widget build(BuildContext context) =>
      LotLoader(id: id, builder: (context, lot) => _SellForm(lot));
}

class _SellForm extends ConsumerStatefulWidget {
  const _SellForm(this.lot);

  final StockLot lot;

  @override
  ConsumerState<_SellForm> createState() => _SellFormState();
}

class _SellFormState extends ConsumerState<_SellForm> {
  late final _quantity = TextEditingController(
    text: decimalText(widget.lot.remaining),
  );
  final _price = TextEditingController();
  final _notes = TextEditingController();
  var _audience = marketRoles.toSet();

  /// What has to be filled in before there is anything to send.
  List<String> _missing = const [];

  StockLot get _lot => widget.lot;

  @override
  void dispose() {
    _quantity.dispose();
    _price.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _sell() async {
    final l10n = AppLocalizations.of(context);
    final quantity = parseDecimal(_quantity.text);
    final price = parseDecimal(_price.text);
    final missing = [
      if (quantity == null) l10n.enterOfferQuantity,
      if (price == null) l10n.enterPrice,
      if (_audience.isEmpty) l10n.chooseAudience,
    ];
    setState(() => _missing = missing);
    if (missing.isNotEmpty) return;
    FocusScope.of(context).unfocus();

    final messenger = ScaffoldMessenger.of(context);
    final notes = _notes.text.trim();
    final saved = await ref
        .read(lotControllerProvider.notifier)
        .sell(
          _lot.id,
          SellStockRequest(
            quantity: quantity!,
            unitPrice: price!,
            visibleTo: [
              for (final role in marketRoles)
                if (_audience.contains(role))
                  SellStockRequestVisibleToItem.fromJson(role.toJson()),
            ],
            notes: notes.isEmpty ? null : notes,
          ),
        );
    if (!saved || !mounted) return;
    messenger.showSnackBar(SnackBar(content: Text(l10n.offerAdded)));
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
      title: l10n.sellStock,
      actions: [
        AppButton.primary(
          label: l10n.addToMarket,
          busy: send.busy,
          onPressed: () => unawaited(_sell()),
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
            NumberField.quantity(
              label: l10n.quantityOfferedLabel,
              controller: _quantity,
              unit: _lot.unit,
              enabled: enabled,
            ),
            NumberField.money(
              label: l10n.yourPriceLabel,
              controller: _price,
              unit: l10n.rupeesPerUnit(unit: _lot.unit),
              enabled: enabled,
              textInputAction: TextInputAction.done,
            ),
            LabeledField(
              label: l10n.notesLabel,
              optional: true,
              child: TextField(
                controller: _notes,
                enabled: enabled,
                maxLength: 1000,
                minLines: 2,
                maxLines: 5,
                textCapitalization: TextCapitalization.sentences,
              ),
            ),
            AudienceField(
              value: _audience,
              enabled: enabled,
              onChanged: (audience) => setState(() => _audience = audience),
            ),
            if (_lot.bestBefore case final day?)
              Text(
                l10n.sellLotExplained(day: format.day(parseDay(day))),
                style: muted,
              ),
          ],
        ),
      ],
    );
  }
}
