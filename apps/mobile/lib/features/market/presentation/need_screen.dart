import 'dart:async';

import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/action_scaffold.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/detail_row.dart';
import 'package:agrisync/core/widgets/progress_line.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:agrisync/features/market/application/market_controller.dart';
import 'package:agrisync/features/market/presentation/widgets/need_loader.dart';
import 'package:agrisync/features/market/presentation/widgets/need_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// One need, with the way to offer to supply it.
class NeedScreen extends StatelessWidget {
  const NeedScreen({required this.id, super.key});

  final String id;

  @override
  Widget build(BuildContext context) =>
      NeedLoader(id: id, builder: (context, post) => _Need(post));
}

class _Need extends ConsumerWidget {
  const _Need(this.post);

  final FeedPost post;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    final muted = AppText.body.copyWith(color: context.colors.textMuted);
    final role = ref.watch(sessionProvider).value?.role;
    final canSupply = role == Role.seller || role == Role.supplier;
    final pending = ref.watch(pendingRequestsProvider)[post.id] ?? const [];
    // One request per post, or per portion.
    final canAskAgain = post.portions.isEmpty
        ? pending.isEmpty
        : post.portions.any((portion) => isOpenPortion(portion, pending));
    String quantity(num value) => format.quantity(value, post.unit);

    return ActionScaffold(
      title: l10n.navMarket,
      actions: [
        if (canSupply && canAskAgain)
          AppButton.primary(
            label: l10n.requestToSupply,
            onPressed: () =>
                unawaited(context.push('/market/${post.id}/request')),
          ),
      ],
      children: [
        Text(post.product, style: AppText.title),
        const SizedBox(height: Space.xs),
        Text(
          l10n.stillNeeded(quantity: quantity(post.remaining)),
          style: AppText.heading,
        ),
        const SizedBox(height: Space.lg),
        ProgressLine(
          label: l10n.arrangedOf(
            arranged: quantity(post.arranged),
            total: quantity(post.quantity),
          ),
          value: post.quantity == 0 ? 0 : post.arranged / post.quantity,
        ),
        const SizedBox(height: Space.lg),
        DetailRow(label: l10n.neededLabel, value: neededWhen(context, post)),
        DetailRow(label: _posterLabel(l10n), value: posterName(post)),
        if (post.category case final category?)
          DetailRow(label: l10n.categoryLabel, value: category),
        if (post.notes case final notes? when notes.isNotEmpty)
          _Section(
            title: l10n.notesLabel,
            children: [Text(notes, style: AppText.body)],
          ),
        if (post.portions.isNotEmpty)
          _Section(
            title: l10n.portionsTitle,
            children: [
              for (final portion in post.portions)
                DetailRow(
                  label: format.day(parseDay(portion.dueDate)),
                  value: l10n.stillNeeded(
                    quantity: quantity(portion.remaining),
                  ),
                ),
            ],
          ),
        if (pending.isNotEmpty)
          _Section(
            title: l10n.yourRequests,
            children: [
              for (final request in pending)
                Padding(
                  padding: const EdgeInsets.only(bottom: Space.sm),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    spacing: Space.xs,
                    children: [
                      Text(
                        l10n.requestSummary(
                          quantity: format.quantity(
                            request.quantity,
                            request.unit,
                          ),
                          price: format.unitPrice(
                            request.unitPrice,
                            request.unit,
                          ),
                          day: format.day(parseDay(request.date)),
                        ),
                        style: AppText.body,
                      ),
                      StatusChip(
                        label: l10n.requestAwaitingReview,
                        tone: StatusTone.warning,
                      ),
                    ],
                  ),
                ),
            ],
          ),
        // Why there is no button.
        if (!canSupply || !canAskAgain)
          Padding(
            padding: const EdgeInsets.only(top: Space.xl),
            child: Text(
              !canSupply
                  ? l10n.buyersViewOnly
                  : pending.isEmpty
                  ? l10n.nothingLeftToRequest
                  : l10n.withdrawToChange,
              style: muted,
            ),
          ),
      ],
    );
  }

  String _posterLabel(AppLocalizations l10n) => switch (post.source) {
    FeedPostSource.buyer => l10n.accountBuyer,
    FeedPostSource.seller => l10n.accountSeller,
    FeedPostSource.supplier => l10n.accountSupplier,
    _ => l10n.postedByLabel,
  };
}

class _Section extends StatelessWidget {
  const _Section({required this.title, required this.children});

  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: Space.xl),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: Space.sm,
      children: [
        Text(title, style: AppText.heading),
        ...children,
      ],
    ),
  );
}
