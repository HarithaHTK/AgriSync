import 'dart:async';

import 'package:agrisync/core/api/app_failure.dart';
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
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/number_field.dart';
import 'package:agrisync/features/demands/application/demands_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Saying what you need, once your products are known.
class NewDemandScreen extends ConsumerWidget {
  const NewDemandScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final products = ref.watch(myProductsProvider);
    final list = products.value;
    if (list != null && list.isNotEmpty) return _DemandForm(list);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.newDemand)),
      body: switch (products) {
        AsyncValue(isLoading: true) => const LoadingRows(count: 2),
        AsyncValue(:final error?) => ErrorState(
          message: AppFailure.from(error).messages(l10n).join('\n'),
          onRetry: () => ref.invalidate(myProductsProvider),
        ),
        _ => EmptyState(message: l10n.noProducts),
      },
    );
  }
}

class _DemandForm extends ConsumerStatefulWidget {
  const _DemandForm(this.products);

  final List<Product> products;

  @override
  ConsumerState<_DemandForm> createState() => _DemandFormState();
}

class _DemandFormState extends ConsumerState<_DemandForm> {
  final _quantity = TextEditingController();
  final _notes = TextEditingController();
  late Product? _product = widget.products.length == 1
      ? widget.products.single
      : null;
  ConsumptionPeriod _period = ConsumptionPeriod.daily;
  var _day = DateUtils.dateOnly(DateTime.now());

  /// What has to be filled in before there is anything to send.
  List<String> _missing = const [];

  @override
  void dispose() {
    _quantity.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final l10n = AppLocalizations.of(context);
    final product = _product;
    final quantity = parseDecimal(_quantity.text);
    final missing = [
      if (product == null) l10n.chooseProduct,
      if (quantity == null || quantity <= 0) l10n.enterNeeded,
    ];
    setState(() => _missing = missing);
    if (missing.isNotEmpty) return;
    FocusScope.of(context).unfocus();

    final messenger = ScaffoldMessenger.of(context);
    final router = GoRouter.of(context);
    final notes = _notes.text.trim();
    final created = await ref
        .read(demandControllerProvider.notifier)
        .create(
          CreateDemandRequest(
            productId: product!.id,
            period: _period,
            date: dayToApi(_day),
            quantity: quantity!,
            unit: CreateDemandRequestUnit.fromJson(product.unit.toJson()),
            fulfillment: DemandFulfillment.atOnce,
            notes: notes.isEmpty ? null : notes,
          ),
        );
    if (created == null || !mounted) return;
    messenger.showSnackBar(SnackBar(content: Text(l10n.demandAdded)));
    // On to the demand, where it can be put on the market.
    router.go('/demands/${created.id}');
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final send = ref.watch(demandControllerProvider);
    final enabled = !send.busy;
    final today = DateUtils.dateOnly(DateTime.now());

    return ActionScaffold(
      title: l10n.newDemand,
      actions: [
        AppButton.primary(
          label: l10n.saveDemand,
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
            LabeledField(
              label: l10n.productLabel,
              child: DropdownButtonFormField<String>(
                initialValue: _product?.id,
                isExpanded: true,
                hint: Text(l10n.chooseProductHint),
                items: [
                  for (final product in widget.products)
                    DropdownMenuItem(
                      value: product.id,
                      child: Text(
                        product.name,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                ],
                onChanged: enabled
                    ? (id) => setState(
                        () => _product = widget.products
                            .where((product) => product.id == id)
                            .firstOrNull,
                      )
                    : null,
              ),
            ),
            NumberField.quantity(
              label: l10n.quantityNeededLabel,
              controller: _quantity,
              unit: _product?.unit.toJson() ?? '',
              enabled: enabled,
              textInputAction: TextInputAction.done,
            ),
            Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(l10n.periodQuestion, style: AppText.label),
                RadioGroup<ConsumptionPeriod>(
                  groupValue: _period,
                  onChanged: (period) =>
                      setState(() => _period = period ?? _period),
                  child: Column(
                    children: [
                      for (final (value, label) in [
                        (ConsumptionPeriod.daily, l10n.periodDay),
                        (ConsumptionPeriod.weekly, l10n.periodWeek),
                        (ConsumptionPeriod.monthly, l10n.periodMonth),
                      ])
                        RadioListTile<ConsumptionPeriod>(
                          value: value,
                          enabled: enabled,
                          contentPadding: EdgeInsets.zero,
                          title: Text(label, style: AppText.body),
                        ),
                    ],
                  ),
                ),
              ],
            ),
            DateField(
              label: switch (_period) {
                ConsumptionPeriod.weekly => l10n.weekStartLabel,
                ConsumptionPeriod.monthly => l10n.monthLabel,
                _ => l10n.dayNeededLabel,
              },
              value: _day,
              firstDate: DateTime(today.year - 1),
              lastDate: DateTime(today.year + 2),
              onChanged: (day) => setState(() => _day = day),
            ),
            ExpansionTile(
              title: Text(l10n.moreDetails, style: AppText.body),
              tilePadding: EdgeInsets.zero,
              shape: const Border(),
              collapsedShape: const Border(),
              // Keeps what was typed when closed.
              maintainState: true,
              children: [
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
    );
  }
}
