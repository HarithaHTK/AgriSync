import 'dart:async';

import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/format/parse_decimal.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/action_scaffold.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/date_field.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/labeled_field.dart';
import 'package:agrisync/core/widgets/number_field.dart';
import 'package:agrisync/features/produce_plans/application/produce_plans_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Planning a crop.
class AddCropScreen extends ConsumerStatefulWidget {
  const AddCropScreen({super.key});

  @override
  ConsumerState<AddCropScreen> createState() => _AddCropScreenState();
}

class _AddCropScreenState extends ConsumerState<AddCropScreen> {
  final _product = TextEditingController();
  final _quantity = TextEditingController();
  final _location = TextEditingController();
  final _notes = TextEditingController();
  var _unit = CreateProducePlanRequestUnitValue.kg;
  DateTime? _from;
  DateTime? _until;
  DateTime? _planting;

  /// What has to be filled in before there is anything to send.
  List<String> _missing = const [];

  @override
  void dispose() {
    _product.dispose();
    _quantity.dispose();
    _location.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _add() async {
    final l10n = AppLocalizations.of(context);
    final product = _product.text.trim();
    final quantity = parseDecimal(_quantity.text);
    final from = _from;
    final missing = [
      if (product.isEmpty) l10n.enterProduct,
      if (quantity == null) l10n.enterExpected,
      if (from == null) l10n.chooseHarvestDay,
    ];
    setState(() => _missing = missing);
    if (missing.isNotEmpty) return;

    final messenger = ScaffoldMessenger.of(context);
    FocusScope.of(context).unfocus();
    String? typed(TextEditingController field) {
      final text = field.text.trim();
      return text.isEmpty ? null : text;
    }

    final added = await ref
        .read(addCropControllerProvider.notifier)
        .add(
          CreateProducePlanRequest(
            product: product,
            unit: CreateProducePlanRequestUnit.fromJson(_unit.value),
            expectedQuantity: quantity!,
            harvestFrom: dayToApi(from!),
            harvestUntil: _until == null ? null : (value: dayToApi(_until!)),
            plantingDate: _planting == null
                ? null
                : (value: dayToApi(_planting!)),
            location: typed(_location),
            notes: typed(_notes),
          ),
        );
    if (!added || !mounted) return;
    messenger.showSnackBar(SnackBar(content: Text(l10n.cropAdded)));
    context.pop();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final send = ref.watch(addCropControllerProvider);
    final enabled = !send.busy;
    final today = DateUtils.dateOnly(DateTime.now());
    final first = DateTime(today.year - 1);
    final last = DateTime(today.year + 5);

    return ActionScaffold(
      title: l10n.addCrop,
      actions: [
        AppButton.primary(
          label: l10n.addCrop,
          busy: send.busy,
          onPressed: () => unawaited(_add()),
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
            LabeledField(
              label: l10n.productLabel,
              child: TextField(
                controller: _product,
                enabled: enabled,
                maxLength: 100,
                textCapitalization: TextCapitalization.sentences,
                textInputAction: TextInputAction.next,
                decoration: const InputDecoration(counterText: ''),
              ),
            ),
            LabeledField(
              label: l10n.unitLabel,
              child: DropdownButtonFormField<CreateProducePlanRequestUnitValue>(
                initialValue: _unit,
                isExpanded: true,
                items: [
                  for (final unit in CreateProducePlanRequestUnitValue.values)
                    DropdownMenuItem(value: unit, child: Text(unit.value)),
                ],
                onChanged: enabled
                    ? (unit) => setState(() => _unit = unit ?? _unit)
                    : null,
              ),
            ),
            NumberField.quantity(
              label: l10n.expectedHarvestLabel,
              controller: _quantity,
              unit: _unit.value,
              enabled: enabled,
              textInputAction: TextInputAction.done,
            ),
            DateField(
              label: l10n.harvestFromLabel,
              value: _from,
              firstDate: first,
              lastDate: last,
              onChanged: (day) => setState(() => _from = day),
            ),
            ExpansionTile(
              title: Text(l10n.moreDetails, style: AppText.body),
              tilePadding: EdgeInsets.zero,
              shape: const Border(),
              collapsedShape: const Border(),
              // Keeps what was typed when closed.
              maintainState: true,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  spacing: Space.lg,
                  children: [
                    DateField(
                      label: l10n.harvestUntilLabel,
                      optional: true,
                      value: _until,
                      firstDate: first,
                      lastDate: last,
                      onChanged: (day) => setState(() => _until = day),
                      onCleared: () => setState(() => _until = null),
                    ),
                    DateField(
                      label: l10n.plantingLabel,
                      optional: true,
                      value: _planting,
                      firstDate: first,
                      lastDate: last,
                      onChanged: (day) => setState(() => _planting = day),
                      onCleared: () => setState(() => _planting = null),
                    ),
                    LabeledField(
                      label: l10n.fieldLabel,
                      optional: true,
                      child: TextField(
                        controller: _location,
                        enabled: enabled,
                        maxLength: 100,
                        textCapitalization: TextCapitalization.sentences,
                        decoration: const InputDecoration(counterText: ''),
                      ),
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
                  ],
                ),
              ],
            ),
          ],
        ),
      ],
    );
  }
}
