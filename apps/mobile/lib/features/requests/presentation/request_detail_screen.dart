import 'dart:async';

import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/action_scaffold.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/confirm_sheet.dart';
import 'package:agrisync/core/widgets/detail_row.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/request_status_chip.dart';
import 'package:agrisync/core/widgets/section.dart';
import 'package:agrisync/features/requests/application/my_request.dart';
import 'package:agrisync/features/requests/application/requests_controller.dart';
import 'package:agrisync/features/requests/presentation/widgets/request_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// One of your requests, with the way to withdraw it.
class RequestDetailScreen extends ConsumerWidget {
  const RequestDetailScreen({required this.id, super.key});

  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final requests = ref.watch(myRequestsProvider);
    for (final request in requests.value ?? const <MyRequest>[]) {
      if (request.id == id) return _Request(request);
    }
    return Scaffold(
      appBar: AppBar(title: Text(l10n.navRequests)),
      body: switch (requests) {
        AsyncValue(isLoading: true) => const LoadingRows(count: 2),
        AsyncValue(:final error?) => ErrorState(
          message: AppFailure.from(error).messages(l10n).join('\n'),
          onRetry: () => ref
            ..invalidate(mySupplyRequestsProvider)
            ..invalidate(myOfferRequestsProvider),
        ),
        _ => EmptyState(
          message: l10n.requestGone,
          actionLabel: l10n.backToRequests,
          // Back keeps the tabs underneath; there is nothing to go back to
          // only if the app was opened on this screen.
          onAction: () =>
              context.canPop() ? context.pop() : context.go('/requests'),
        ),
      },
    );
  }
}

class _Request extends ConsumerWidget {
  const _Request(this.request);

  final MyRequest request;

  Future<void> _withdraw(BuildContext context, WidgetRef ref) async {
    final l10n = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final controller = ref.read(withdrawControllerProvider.notifier);
    final format = context.format;
    final day = format.day(parseDay(request.date));
    final quantity = format.quantity(request.quantity, request.unit);
    final price = format.unitPrice(request.unitPrice, request.unit);
    final confirmed = await showConfirmSheet(
      context,
      title: l10n.withdrawTitle,
      facts: [
        switch (request) {
          SupplyEntry() => l10n.withdrawSupplyFact(
            quantity: quantity,
            product: request.product,
            name: request.otherName,
            price: price,
            day: day,
          ),
          OfferEntry() => l10n.withdrawOfferFact(
            quantity: quantity,
            product: request.product,
            name: request.otherName,
            price: price,
            day: day,
          ),
        },
      ],
      confirmLabel: l10n.withdrawRequest,
      danger: true,
    );
    if (!confirmed) return;
    if (!await controller.withdraw(request)) return;
    messenger.showSnackBar(SnackBar(content: Text(l10n.requestWithdrawnDone)));
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final send = ref.watch(withdrawControllerProvider);
    final risk = cropRisk(l10n, request);
    final note = statusNote(l10n, request);
    final supplying = request is SupplyEntry;
    final muted = AppText.body.copyWith(color: context.colors.textMuted);

    return ActionScaffold(
      title: l10n.navRequests,
      actions: [
        if (request.isPending)
          AppButton.danger(
            label: l10n.withdrawRequest,
            busy: send.busy,
            onPressed: () => unawaited(_withdraw(context, ref)),
          ),
      ],
      children: [
        if (send.failure case final failure?)
          Padding(
            padding: const EdgeInsets.only(bottom: Space.lg),
            child: FormErrors(messages: failure.messages(l10n)),
          ),
        Text(request.product, style: AppText.title),
        const SizedBox(height: Space.xs),
        Text(
          supplying
              ? l10n.youSupply(amount: requestAmount(context, request))
              : l10n.youBuy(amount: requestAmount(context, request)),
          style: AppText.heading,
        ),
        const SizedBox(height: Space.sm),
        Wrap(
          spacing: Space.sm,
          runSpacing: Space.sm,
          children: [requestStatusChip(l10n, request.status), ?risk?.chip],
        ),
        if (risk != null) ...[
          const SizedBox(height: Space.md),
          Text(risk.explanation, style: AppText.body),
        ],
        const SizedBox(height: Space.lg),
        DetailRow(
          label: supplying ? l10n.toLabel : l10n.fromLabel,
          value: request.otherName,
        ),
        DetailRow(
          label: l10n.deliveryDayLabel,
          value: format.day(parseDay(request.date)),
        ),
        if (request.portionDueDate case final due?)
          DetailRow(
            label: l10n.portionDueLabel,
            value: format.day(parseDay(due)),
          ),
        if (request.pieceStatus case final status?)
          DetailRow(
            label: l10n.onTheOrderLabel,
            value: pieceStatusLabel(l10n, status),
          ),
        DetailRow(
          label: l10n.sentLabel,
          value: format.timestamp(request.createdAt),
        ),
        if (request.rejectReason case final reason? when reason.isNotEmpty)
          Section(
            title: l10n.reasonLabel,
            children: [Text(reason, style: AppText.body)],
          ),
        if (request.notes case final notes? when notes.isNotEmpty)
          Section(
            title: l10n.yourMessageLabel,
            children: [Text(notes, style: AppText.body)],
          ),
        if (note != null)
          Padding(
            padding: const EdgeInsets.only(top: Space.xl),
            child: Text(note, style: muted),
          ),
      ],
    );
  }
}
