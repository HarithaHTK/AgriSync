import 'dart:async';

import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/core/widgets/message_state.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:agrisync/features/market/application/market_controller.dart';
import 'package:agrisync/features/market/presentation/widgets/need_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// What others need supplied.
class MarketScreen extends ConsumerStatefulWidget {
  const MarketScreen({super.key});

  @override
  ConsumerState<MarketScreen> createState() => _MarketScreenState();
}

class _MarketScreenState extends ConsumerState<MarketScreen> {
  final _search = TextEditingController();

  @override
  void initState() {
    super.initState();
    _search.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _refresh() async {
    ref.invalidate(myRequestsProvider);
    // A failure is shown by the screen.
    await ref.refresh(needsProvider.future).then((_) {}, onError: (_) {});
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final needs = ref.watch(needsProvider);
    final pending = ref.watch(pendingRequestsProvider);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.navMarket)),
      body: switch (needs) {
        // Shown during a refresh too, and after one that failed.
        AsyncValue(:final value?) => _list(context, needs, value, pending),
        AsyncValue(:final error?, isLoading: false) => ErrorState(
          message: AppFailure.from(error).messages(l10n).join('\n'),
          onRetry: () => ref.invalidate(needsProvider),
        ),
        _ => const LoadingRows(),
      },
    );
  }

  Widget _list(
    BuildContext context,
    AsyncValue<List<FeedPost>> needs,
    List<FeedPost> posts,
    Map<String, List<SupplyRequest>> pending,
  ) {
    final l10n = AppLocalizations.of(context);
    final typed = _search.text.trim();
    final query = typed.toLowerCase();
    final shown = [
      for (final post in posts)
        if (post.product.toLowerCase().contains(query)) post,
    ];
    final failure = needs.error;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (posts.isNotEmpty) _searchField(context),
        if (failure != null && !needs.isLoading)
          Padding(
            padding: const EdgeInsets.all(Space.screen),
            child: FormErrors(
              messages: AppFailure.from(failure).messages(l10n),
            ),
          ),
        Expanded(
          child: RefreshIndicator(
            onRefresh: _refresh,
            child: shown.isEmpty
                ? ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    children: [
                      EmptyState(
                        message: posts.isEmpty
                            ? l10n.marketEmpty
                            : l10n.marketNoMatch(query: typed),
                      ),
                    ],
                  )
                : ListView.separated(
                    physics: const AlwaysScrollableScrollPhysics(),
                    keyboardDismissBehavior:
                        ScrollViewKeyboardDismissBehavior.onDrag,
                    itemCount: shown.length,
                    separatorBuilder: (context, index) => const Divider(),
                    itemBuilder: (context, index) =>
                        _row(context, shown[index], pending[shown[index].id]),
                  ),
          ),
        ),
      ],
    );
  }

  Widget _searchField(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return DecoratedBox(
      decoration: BoxDecoration(
        border: Border(bottom: BorderSide(color: context.colors.border)),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: Space.screen,
          vertical: Space.sm,
        ),
        child: TextField(
          controller: _search,
          textInputAction: TextInputAction.search,
          decoration: InputDecoration(
            hintText: l10n.searchByProduct,
            prefixIcon: const Icon(Icons.search),
            suffixIcon: _search.text.isEmpty
                ? null
                : IconButton(
                    tooltip: l10n.clearSearch,
                    onPressed: _search.clear,
                    icon: const Icon(Icons.close),
                  ),
          ),
        ),
      ),
    );
  }

  Widget _row(
    BuildContext context,
    FeedPost post,
    List<SupplyRequest>? pending,
  ) {
    final l10n = AppLocalizations.of(context);
    return ListRow(
      title: post.product,
      status: pending == null
          ? null
          : StatusChip(
              label: l10n.requestAwaitingReview,
              tone: StatusTone.warning,
            ),
      lines: [
        l10n.stillNeeded(
          quantity: context.format.quantity(post.remaining, post.unit),
        ),
        l10n.posterNeedsBy(
          name: posterName(post),
          when: neededWhen(context, post),
        ),
      ],
      onTap: () => unawaited(context.push('/market/${post.id}')),
    );
  }
}
