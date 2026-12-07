import 'dart:async';

import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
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
import 'package:agrisync/features/offers/application/offers_controller.dart';
import 'package:agrisync/features/produce_plans/presentation/widgets/crop_text.dart';
import 'package:agrisync/features/produce_plans/presentation/widgets/plan_loader.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Putting a crop on sale before it's harvested. The offer takes its dates
/// from the crop.
class SellCropScreen extends StatelessWidget {
  const SellCropScreen({required this.id, super.key});

  final String id;

  @override
  Widget build(BuildContext context) =>
      PlanLoader(id: id, builder: (context, plan) => _SellForm(plan));
}

class _SellForm extends ConsumerStatefulWidget {
  const _SellForm(this.plan);

  final ProducePlan plan;

  @override
  ConsumerState<_SellForm> createState() => _SellFormState();
}

class _SellFormState extends ConsumerState<_SellForm> {
  final _quantity = TextEditingController();
  final _price = TextEditingController();
  final _notes = TextEditingController();
  var _audience = marketRoles.toSet();

  /// What has to be filled in before there is anything to send.
  List<String> _missing = const [];

  ProducePlan get _plan => widget.plan;

  @override
  void initState() {
    super.initState();
    // With nothing offered yet, the likeliest amount is all of it. With
    // offers already, the server knows how much is left to offer.
    if (_plan.offers.isEmpty) {
      _quantity.text = decimalText(_plan.expectedQuantity);
    }
  }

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
    final router = GoRouter.of(context);
    final notes = _notes.text.trim();
    final outcome = await ref.read(sellControllerProvider.notifier).sell(
      CreateProduceOfferRequest(
        producePlanId: _plan.id,
        product: _plan.product,
        category: _plan.category,
        unit: CreateProduceOfferRequestUnit.fromJson(_plan.unit),
        quantity: quantity!,
        unitPrice: price!,
        availableFrom: _plan.harvestFrom,
        availableUntil: _plan.harvestUntil == null
            ? null
            : (value: _plan.harvestUntil),
        location: _plan.location,
        notes: notes.isEmpty ? null : notes,
      ),
      [
        for (final role in marketRoles)
          if (_audience.contains(role)) role,
      ],
    );
    if (!mounted) return;
    switch (outcome) {
      case SellListed():
        messenger.showSnackBar(SnackBar(content: Text(l10n.offerAdded)));
        router.pop();
      case SellSavedOffMarket(:final offerId, :final failure):
        messenger.showSnackBar(
          SnackBar(
            content: Text(
              l10n.offerSavedOffMarket(
                reason: failure.messages(l10n).join(' '),
              ),
            ),
          ),
        );
        unawaited(router.pushReplacement('/offers/$offerId'));
      case SellNotSaved():
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final send = ref.watch(sellControllerProvider);
    final enabled = !send.busy;
    final muted = AppText.small.copyWith(color: context.colors.textMuted);

    return ActionScaffold(
      title: l10n.sellBeforeHarvest,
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
                Text(_plan.product, style: AppText.heading),
                Text(
                  l10n.quantityExpected(
                    quantity: format.quantity(
                      _plan.expectedQuantity,
                      _plan.unit,
                    ),
                  ),
                  style: muted,
                ),
                Text(
                  l10n.harvestOn(when: harvestWindow(context, _plan)),
                  style: muted,
                ),
              ],
            ),
            NumberField.quantity(
              label: l10n.quantityOfferedLabel,
              controller: _quantity,
              unit: _plan.unit,
              enabled: enabled,
            ),
            NumberField.money(
              label: l10n.yourPriceLabel,
              controller: _price,
              unit: l10n.rupeesPerUnit(unit: _plan.unit),
              enabled: enabled,
              textInputAction: TextInputAction.done,
            ),
            LabeledField(
              label: l10n.notesLabel,
              optional: true,
              child: TextField(
                controller: _notes,
                enabled: enabled,
                maxLength: 500,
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
            Text(l10n.sellExplained, style: muted),
          ],
        ),
      ],
    );
  }
}
