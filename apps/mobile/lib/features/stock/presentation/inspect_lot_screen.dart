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
import 'package:agrisync/core/widgets/date_field.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/labeled_field.dart';
import 'package:agrisync/core/widgets/number_field.dart';
import 'package:agrisync/features/stock/application/stock_controller.dart';
import 'package:agrisync/features/stock/presentation/widgets/lot_loader.dart';
import 'package:agrisync/features/stock/presentation/widgets/lot_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Recording a lot's quality check.
class InspectLotScreen extends StatelessWidget {
  const InspectLotScreen({required this.id, super.key});

  final String id;

  @override
  Widget build(BuildContext context) =>
      LotLoader(id: id, builder: (context, lot) => _InspectForm(lot));
}

class _InspectForm extends ConsumerStatefulWidget {
  const _InspectForm(this.lot);

  final StockLot lot;

  @override
  ConsumerState<_InspectForm> createState() => _InspectFormState();
}

class _InspectFormState extends ConsumerState<_InspectForm> {
  // What the form started with, so that only changes are sent.
  late final StockLot _before = widget.lot;
  late final _checkedBy = TextEditingController(text: _before.inspectedBy);
  late final _storage = TextEditingController(text: _before.storageLocation);
  late final _temperature = TextEditingController(
    text: _numberText(_before.temperatureC),
  );
  late final _moisture = TextEditingController(
    text: _numberText(_before.moisturePct),
  );
  late final _notes = TextEditingController(text: _before.notes);
  late String? _quality = _before.quality?.toJson();
  late DateTime? _bestBefore = _day(_before.bestBefore);
  late DateTime? _sellFrom = _day(_before.sellFrom);

  /// What has to be filled in before there is anything to send.
  List<String> _missing = const [];

  static String _numberText(num? value) =>
      value == null ? '' : decimalText(value);

  static DateTime? _day(String? value) =>
      value == null ? null : parseDay(value);

  @override
  void dispose() {
    _checkedBy.dispose();
    _storage.dispose();
    _temperature.dispose();
    _moisture.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final l10n = AppLocalizations.of(context);
    final quality = _quality;
    final bestBefore = _bestBefore;
    final missing = [
      if (quality == null) l10n.chooseQuality,
      if (bestBefore == null) l10n.chooseBestBefore,
    ];
    setState(() => _missing = missing);
    if (missing.isNotEmpty) return;
    FocusScope.of(context).unfocus();

    // Left out when unchanged; an emptied field clears what was there.
    ({String? value})? text(TextEditingController field, String? before) {
      final value = field.text.trim();
      if (value == (before ?? '')) return null;
      return (value: value.isEmpty ? null : value);
    }

    ({num? value})? number(TextEditingController field, num? before) {
      final value = parseDecimal(field.text);
      return value == before ? null : (value: value);
    }

    final sellFrom = _sellFrom == null ? null : dayToApi(_sellFrom!);
    final messenger = ScaffoldMessenger.of(context);
    final saved = await ref
        .read(lotControllerProvider.notifier)
        .inspect(
          _before.id,
          InspectStockLotRequest(
            quality: InspectStockLotRequestQuality.fromJson(quality),
            bestBefore: dayToApi(bestBefore!),
            sellFrom: sellFrom == _before.sellFrom ? null : (value: sellFrom),
            inspectedBy: text(_checkedBy, _before.inspectedBy),
            storageLocation: text(_storage, _before.storageLocation),
            temperatureC: number(_temperature, _before.temperatureC),
            moisturePct: number(_moisture, _before.moisturePct),
            notes: text(_notes, _before.notes),
          ),
        );
    if (!saved || !mounted) return;
    messenger.showSnackBar(SnackBar(content: Text(l10n.inspectionSaved)));
    context.pop();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final send = ref.watch(lotControllerProvider);
    final enabled = !send.busy;
    final stocked = parseDay(_before.stockedAt);
    final last = DateTime(DateTime.now().year + 5);

    Widget line(TextEditingController controller, String label) => LabeledField(
      label: label,
      optional: true,
      child: TextField(
        controller: controller,
        enabled: enabled,
        maxLength: 100,
        textCapitalization: TextCapitalization.sentences,
        decoration: const InputDecoration(counterText: ''),
      ),
    );

    return ActionScaffold(
      title: l10n.inspectLot,
      actions: [
        AppButton.primary(
          label: l10n.saveInspection,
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
              messages: _missing.isNotEmpty
                  ? _missing
                  : send.failure?.messages(l10n) ?? const [],
            ),
            Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: Space.xs,
              children: [
                Text(_before.product, style: AppText.heading),
                Text(
                  l10n.quantityInLot(
                    // A lot set aside for an order on arrival has nothing
                    // free, but is still there to be checked.
                    quantity: format.quantity(
                      _before.remaining > 0
                          ? _before.remaining
                          : _before.quantity,
                      _before.unit,
                    ),
                    code: _before.code,
                  ),
                  style: AppText.small.copyWith(
                    color: context.colors.textMuted,
                  ),
                ),
              ],
            ),
            Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(l10n.qualityLabelText, style: AppText.label),
                RadioGroup<String>(
                  groupValue: _quality,
                  onChanged: (value) => setState(() => _quality = value),
                  child: Column(
                    children: [
                      for (final quality in lotQualities)
                        RadioListTile<String>(
                          value: quality.toJson(),
                          enabled: enabled,
                          contentPadding: EdgeInsets.zero,
                          title: Text(
                            qualityLabel(l10n, quality.toJson()),
                            style: AppText.body,
                          ),
                        ),
                    ],
                  ),
                ),
              ],
            ),
            DateField(
              label: l10n.bestBeforeLabel,
              value: _bestBefore,
              firstDate: stocked,
              lastDate: last,
              onChanged: (day) => setState(() => _bestBefore = day),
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
                      label: l10n.sellFromLabel,
                      optional: true,
                      value: _sellFrom,
                      firstDate: stocked,
                      lastDate: last,
                      onChanged: (day) => setState(() => _sellFrom = day),
                      onCleared: () => setState(() => _sellFrom = null),
                    ),
                    line(_storage, l10n.storageLabel),
                    line(_checkedBy, l10n.checkedByLabel),
                    NumberField.reading(
                      label: l10n.temperatureLabel,
                      controller: _temperature,
                      unit: l10n.celsius,
                      signed: true,
                      enabled: enabled,
                    ),
                    NumberField.reading(
                      label: l10n.moistureLabel,
                      controller: _moisture,
                      unit: l10n.percent,
                      enabled: enabled,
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
