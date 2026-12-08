import 'dart:async';

import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/format/parse_decimal.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/action_scaffold.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/detail_row.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/number_field.dart';
import 'package:agrisync/features/orders/application/orders_controller.dart';
import 'package:agrisync/features/orders/presentation/widgets/order_loader.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Filling an order from your lots: the server picks them, you confirm.
class AssignStockScreen extends StatelessWidget {
  const AssignStockScreen({required this.id, super.key});

  final String id;

  @override
  Widget build(BuildContext context) =>
      OrderLoader(id: id, builder: (context, order) => _AssignForm(order));
}

class _AssignForm extends ConsumerStatefulWidget {
  const _AssignForm(this.order);

  final SellerOrder order;

  @override
  ConsumerState<_AssignForm> createState() => _AssignFormState();
}

class _AssignFormState extends ConsumerState<_AssignForm> {
  /// The quantity the lots on screen are for.
  late num _asked = widget.order.unassigned;
  late final _quantity = TextEditingController(text: decimalText(_asked));

  SellerOrder get _order => widget.order;

  @override
  void dispose() {
    _quantity.dispose();
    super.dispose();
  }

  Future<void> _assign(OrderStockPlan plan) async {
    final l10n = AppLocalizations.of(context);
    FocusScope.of(context).unfocus();
    final messenger = ScaffoldMessenger.of(context);
    final saved = await ref
        .read(orderControllerProvider.notifier)
        .assignStock(
          _order.id,
          // These lots, so what is assigned is what was shown.
          AssignOrderStockRequest(
            quantity: plan.covered,
            lotIds: [for (final line in plan.lines) line.lot.id],
          ),
        );
    if (!saved || !mounted) return;
    messenger.showSnackBar(SnackBar(content: Text(l10n.stockAssigned)));
    context.pop();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final send = ref.watch(orderControllerProvider);
    final provider = orderStockPlanProvider((id: _order.id, quantity: _asked));
    final preview = ref.watch(provider);
    final plan = preview.isLoading ? null : preview.value;
    final muted = AppText.small.copyWith(color: context.colors.textMuted);
    String quantity(num value) => format.quantity(value, _order.unit);

    final typed = parseDecimal(_quantity.text);
    // Changed since the lots were picked, so they are asked for again.
    final stale = typed != _asked;

    return ActionScaffold(
      title: l10n.assignStock,
      actions: [
        if (stale)
          AppButton.primary(
            label: l10n.showLots,
            onPressed: typed == null || typed <= 0
                ? null
                : () {
                    FocusScope.of(context).unfocus();
                    setState(() => _asked = typed);
                  },
          )
        else if (plan != null && plan.lines.isNotEmpty)
          AppButton.primary(
            label: l10n.assignQuantity(quantity: quantity(plan.covered)),
            busy: send.busy,
            onPressed: () => unawaited(_assign(plan)),
          ),
      ],
      children: [
        if (send.failure case final failure?) ...[
          FormErrors(messages: failure.messages(l10n)),
          const SizedBox(height: Space.lg),
        ],
        Text(_order.product, style: AppText.heading),
        const SizedBox(height: Space.xs),
        Text(
          l10n.stillToSource(
            quantity: quantity(_order.unassigned),
            day: format.day(parseDay(_order.date)),
          ),
          style: muted,
        ),
        const SizedBox(height: Space.lg),
        NumberField.quantity(
          label: l10n.assignQuantityLabel,
          controller: _quantity,
          unit: _order.unit,
          enabled: !send.busy,
          textInputAction: TextInputAction.done,
          onChanged: (_) => setState(() {}),
        ),
        const SizedBox(height: Space.lg),
        if (stale)
          Text(l10n.showLotsHint, style: muted)
        else if (preview.isLoading)
          const LoadingRows(count: 2, inset: false)
        else if (preview.error case final error?)
          ErrorState(
            message: AppFailure.from(error).messages(l10n).join('\n'),
            onRetry: () => ref.invalidate(provider),
          )
        else if (plan != null) ...[
          if (plan.lines.isEmpty)
            Text(l10n.noUsableStock, style: AppText.body)
          else ...[
            if (plan.shortfall > 0) ...[
              Text(
                l10n.stockCovers(
                  covered: quantity(plan.covered),
                  requested: quantity(plan.requested),
                ),
                style: AppText.body,
              ),
              const SizedBox(height: Space.md),
            ],
            Text(l10n.lotsToUse, style: AppText.label),
            for (final line in plan.lines) ...[
              DetailRow(label: line.lot.code, value: quantity(line.take)),
              if (line.lot.bestBefore case final day?)
                Text(
                  l10n.bestBeforeOn(day: format.day(parseDay(day))),
                  style: muted,
                ),
            ],
          ],
          if (plan.awaitingInspectionLots > 0) ...[
            const SizedBox(height: Space.lg),
            Text(
              l10n.lotsAwaitingCheck(
                count: plan.awaitingInspectionLots.toInt(),
              ),
              style: muted,
            ),
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: TextButton(
                style: TextButton.styleFrom(padding: EdgeInsets.zero),
                // Not pushed: My stocks is a tab for some, and a tab can't be
                // opened on top of this form.
                onPressed: () => context.go('/stocks'),
                child: Text(l10n.openMyStocks),
              ),
            ),
          ],
          if (plan.expiredLots > 0) ...[
            const SizedBox(height: Space.sm),
            Text(
              l10n.lotsTooOld(count: plan.expiredLots.toInt()),
              style: muted,
            ),
          ],
        ],
      ],
    );
  }
}
