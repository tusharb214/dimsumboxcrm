 import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, CornerDownRight, Plus, Save, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { posSetupApi } from '../../../api/posServices';
import { FranchiseProduct, ProductOption, ProductOptionGroup } from '../../../types/pos';
import { useLanguage } from '../i18n/LanguageContext';

interface GroupDraft {
  title: string;
  titleHi: string;
  required: boolean;
  parentOptionId: string; // '' = always shown
}

interface OptionDraft {
  label: string;
  labelHi: string;
  priceDelta: string;
  active: boolean;
}

const emptyOptionDraft: OptionDraft = { label: '', labelHi: '', priceDelta: '0', active: true };
const emptyGroupDraft: GroupDraft = { title: '', titleHi: '', required: true, parentOptionId: '' };

const bySortOrder = (a: { sortOrder: number; id: number }, b: { sortOrder: number; id: number }) =>
  a.sortOrder - b.sortOrder || a.id - b.id;

interface ProductOptionsEditorProps {
  product: FranchiseProduct;
  onClose: () => void;
  // Called after any successful change so the parent can refresh its list.
  onChanged: () => void;
}

// Editor for a product's option steps (groups) and their choices (options).
export const ProductOptionsEditor: React.FC<ProductOptionsEditorProps> = ({ product, onClose, onChanged }) => {
  const { t } = useLanguage();
  const [groups, setGroups] = useState<ProductOptionGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [groupDrafts, setGroupDrafts] = useState<Record<number, GroupDraft>>({});
  const [optionDrafts, setOptionDrafts] = useState<Record<number, OptionDraft>>({});
  const [newOptionDrafts, setNewOptionDrafts] = useState<Record<number, OptionDraft>>({});
  // "Add step" form: the step itself plus its first choices with extra prices.
  const [newGroup, setNewGroup] = useState<GroupDraft>(emptyGroupDraft);
  const [newGroupChoices, setNewGroupChoices] = useState<OptionDraft[]>([{ ...emptyOptionDraft }]);

  const load = useCallback(async () => {
    try {
      const res = await posSetupApi.getOptionGroups(product.id);
      const list: ProductOptionGroup[] = (res.data as any)?.data ?? [];
      list.forEach((g) => g.options.sort(bySortOrder));
      setGroups(list);
      const gd: Record<number, GroupDraft> = {};
      const od: Record<number, OptionDraft> = {};
      list.forEach((g) => {
        gd[g.id] = {
          title: g.title,
          titleHi: g.titleHi ?? '',
          required: g.required,
          parentOptionId: g.parentOptionId ? String(g.parentOptionId) : '',
        };
        g.options.forEach((o) => {
          od[o.id] = {
            label: o.label,
            labelHi: o.labelHi ?? '',
            priceDelta: String(o.priceDelta ?? 0),
            active: o.active,
          };
        });
      });
      setGroupDrafts(gd);
      setOptionDrafts(od);
    } catch {
      toast.error(t('optionsEditor.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [product.id, t]);

  useEffect(() => {
    load();
  }, [load]);

  // Close on Escape and lock background scroll while open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  // Groups in tree order with their depth: root steps, each followed by the
  // steps that depend on its choices.
  const orderedGroups = useMemo(() => {
    const result: { group: ProductOptionGroup; depth: number }[] = [];
    const visited = new Set<number>();
    const childrenOf = (parentOptionId: number | null) =>
      groups.filter((g) => (g.parentOptionId ?? null) === parentOptionId).sort(bySortOrder);
    const walk = (list: ProductOptionGroup[], depth: number) => {
      list.forEach((g) => {
        if (visited.has(g.id)) return;
        visited.add(g.id);
        result.push({ group: g, depth });
        g.options.forEach((o) => walk(childrenOf(o.id), depth + 1));
      });
    };
    walk(childrenOf(null), 0);
    // Anything unreachable (e.g. parent option deleted elsewhere) is still listed.
    groups.filter((g) => !visited.has(g.id)).sort(bySortOrder).forEach((g) => result.push({ group: g, depth: 0 }));
    return result;
  }, [groups]);

  // A group cannot depend on its own choices or on choices of the steps below it.
  const descendantGroupIds = (groupId: number): Set<number> => {
    const ids = new Set<number>([groupId]);
    const queue: number[] = [groupId];
    while (queue.length > 0) {
      const current = groups.find((g) => g.id === queue.shift());
      const optionIds = new Set((current?.options ?? []).map((o) => o.id));
      const children = groups.filter(
        (g) => g.parentOptionId != null && optionIds.has(g.parentOptionId) && !ids.has(g.id)
      );
      children.forEach((child) => {
        ids.add(child.id);
        queue.push(child.id);
      });
    }
    return ids;
  };

  const run = async (action: () => Promise<unknown>, successKey: string, failKey: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(t(successKey));
      await load();
      onChanged();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || t(failKey));
    } finally {
      setBusy(false);
    }
  };

  const parsePrice = (value: string): number | null => {
    const n = value.trim() === '' ? 0 : Number(value);
    return Number.isFinite(n) ? n : null;
  };

  // ─── Group actions ────────────────────────────────────────────────
  const addGroup = () => {
    const title = newGroup.title.trim();
    if (!title) return toast.error(t('optionsEditor.titleRequired'));
    // Rows with an empty choice name are ignored.
    const rows = newGroupChoices.filter((c) => c.label.trim());
    const prices = rows.map((c) => parsePrice(c.priceDelta));
    if (prices.some((p) => p === null)) return toast.error(t('optionsEditor.invalidPrice'));
    run(
      async () => {
        const res = await posSetupApi.createOptionGroup(product.id, {
          title,
          titleHi: newGroup.titleHi.trim() || null,
          required: newGroup.required,
          parentOptionId: newGroup.parentOptionId ? Number(newGroup.parentOptionId) : null,
        });
        const groupId: number | undefined = (res.data as any)?.data?.id;
        if (groupId) {
          // Sequential so the choices keep the order they were typed in.
          for (let i = 0; i < rows.length; i++) {
            await posSetupApi.createOption(groupId, {
              label: rows[i].label.trim(),
              labelHi: rows[i].labelHi.trim() || null,
              priceDelta: prices[i] as number,
              active: true,
            });
          }
        }
        setNewGroup(emptyGroupDraft);
        setNewGroupChoices([{ ...emptyOptionDraft }]);
      },
      'optionsEditor.saved',
      'optionsEditor.saveFailed'
    );
  };

  const updateNewGroupChoice = (index: number, patch: Partial<OptionDraft>) =>
    setNewGroupChoices((prev) => prev.map((c, i) => (i === index ? { ...c, ...patch } : c)));

  const saveGroup = (group: ProductOptionGroup) => {
    const d = groupDrafts[group.id];
    if (!d?.title.trim()) return toast.error(t('optionsEditor.titleRequired'));
    run(
      () =>
        posSetupApi.updateOptionGroup(group.id, {
          title: d.title.trim(),
          titleHi: d.titleHi.trim() || null,
          required: d.required,
          parentOptionId: d.parentOptionId ? Number(d.parentOptionId) : null,
        }),
      'optionsEditor.saved',
      'optionsEditor.saveFailed'
    );
  };

  const deleteGroup = (group: ProductOptionGroup) => {
    if (!window.confirm(t('optionsEditor.confirmDeleteGroup', { name: group.title }))) return;
    run(() => posSetupApi.deleteOptionGroup(group.id), 'optionsEditor.deleted', 'optionsEditor.deleteFailed');
  };

  const moveGroup = (group: ProductOptionGroup, direction: -1 | 1) => {
    const siblings = groups
      .filter((g) => (g.parentOptionId ?? null) === (group.parentOptionId ?? null))
      .sort(bySortOrder);
    const index = siblings.findIndex((g) => g.id === group.id);
    const target = index + direction;
    if (target < 0 || target >= siblings.length) return;
    const ids = siblings.map((g) => g.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    run(() => posSetupApi.reorderOptionGroups(product.id, ids), 'optionsEditor.saved', 'optionsEditor.saveFailed');
  };

  // ─── Option actions ───────────────────────────────────────────────
  const addOption = (group: ProductOptionGroup) => {
    const d = newOptionDrafts[group.id] ?? emptyOptionDraft;
    if (!d.label.trim()) return toast.error(t('optionsEditor.labelRequired'));
    const priceDelta = parsePrice(d.priceDelta);
    if (priceDelta === null) return toast.error(t('optionsEditor.invalidPrice'));
    run(
      async () => {
        await posSetupApi.createOption(group.id, {
          label: d.label.trim(),
          labelHi: d.labelHi.trim() || null,
          priceDelta,
          active: true,
        });
        setNewOptionDrafts((prev) => ({ ...prev, [group.id]: emptyOptionDraft }));
      },
      'optionsEditor.saved',
      'optionsEditor.saveFailed'
    );
  };

  const saveOption = (option: ProductOption) => {
    const d = optionDrafts[option.id];
    if (!d?.label.trim()) return toast.error(t('optionsEditor.labelRequired'));
    const priceDelta = parsePrice(d.priceDelta);
    if (priceDelta === null) return toast.error(t('optionsEditor.invalidPrice'));
    run(
      () =>
        posSetupApi.updateOption(option.id, {
          label: d.label.trim(),
          labelHi: d.labelHi.trim() || null,
          priceDelta,
          active: d.active,
        }),
      'optionsEditor.saved',
      'optionsEditor.saveFailed'
    );
  };

  const deleteOption = (option: ProductOption) => {
    if (!window.confirm(t('optionsEditor.confirmDeleteOption', { name: option.label }))) return;
    run(() => posSetupApi.deleteOption(option.id), 'optionsEditor.deleted', 'optionsEditor.deleteFailed');
  };

  const moveOption = (group: ProductOptionGroup, option: ProductOption, direction: -1 | 1) => {
    const ids = group.options.map((o) => o.id);
    const index = ids.indexOf(option.id);
    const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    run(() => posSetupApi.reorderOptions(group.id, ids), 'optionsEditor.saved', 'optionsEditor.saveFailed');
  };

  const updateGroupDraft = (id: number, patch: Partial<GroupDraft>) =>
    setGroupDrafts((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  const updateOptionDraft = (id: number, patch: Partial<OptionDraft>) =>
    setOptionDrafts((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  const updateNewOptionDraft = (groupId: number, patch: Partial<OptionDraft>) =>
    setNewOptionDrafts((prev) => ({ ...prev, [groupId]: { ...(prev[groupId] ?? emptyOptionDraft), ...patch } }));

  const iconButton =
    'min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('optionsEditor.title', { name: product.name })}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-3xl bg-white rounded-t-2xl sm:rounded-2xl shadow-xl flex flex-col max-h-[95vh]"
      >
        {/* Header */}
        <div className="flex items-start gap-3 p-4 border-b border-slate-200">
          <div className="flex-1 min-w-0">
            <h2 className="text-black font-bold break-words">{t('optionsEditor.title', { name: product.name })}</h2>
            <p className="text-xs text-slate-500 mt-1">{t('optionsEditor.help')}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t('optionsEditor.close')} className={iconButton}>
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {loading ? (
            <p className="text-sm text-slate-500">{t('optionsEditor.loading')}</p>
          ) : orderedGroups.length === 0 ? (
            <p className="text-sm text-slate-500">{t('optionsEditor.empty')}</p>
          ) : (
            orderedGroups.map(({ group, depth }) => {
              const gd = groupDrafts[group.id];
              if (!gd) return null;
              const blocked = descendantGroupIds(group.id);
              const parentChoices = groups
                .filter((g) => !blocked.has(g.id))
                .flatMap((g) => g.options.map((o) => ({ id: o.id, text: `${g.title} › ${o.label}` })));
              const newDraft = newOptionDrafts[group.id] ?? emptyOptionDraft;
              return (
                <div
                  key={group.id}
                  className="border border-slate-200 rounded-xl p-3 space-y-3"
                  style={{ marginLeft: `${Math.min(depth, 3) * 12}px` }}
                >
                  {/* Step fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs text-slate-500 mb-1 flex items-center gap-1">
                        {depth > 0 && <CornerDownRight className="w-3.5 h-3.5 text-[#E3422C]" />}
                        {t('optionsEditor.groupTitle')}
                      </label>
                      <input
                        value={gd.title}
                        onChange={(e) => updateGroupDraft(group.id, { title: e.target.value })}
                        className="input-field w-full text-sm min-h-[44px]"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-500 mb-1 block">{t('optionsEditor.groupTitleHi')}</label>
                      <input
                        value={gd.titleHi}
                        onChange={(e) => updateGroupDraft(group.id, { titleHi: e.target.value })}
                        placeholder={gd.title}
                        lang="hi"
                        className="input-field w-full text-sm min-h-[44px]"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-500 mb-1 block">{t('optionsEditor.showAfter')}</label>
                      <select
                        value={gd.parentOptionId}
                        onChange={(e) => updateGroupDraft(group.id, { parentOptionId: e.target.value })}
                        className="input-field w-full text-sm min-h-[44px]"
                      >
                        <option value="">{t('optionsEditor.always')}</option>
                        {parentChoices.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.text}
                          </option>
                        ))}
                      </select>
                    </div>
                    <label className="flex items-center gap-2 min-h-[44px] sm:mt-5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={gd.required}
                        onChange={(e) => updateGroupDraft(group.id, { required: e.target.checked })}
                        className="h-5 w-5"
                      />
                      <span className="text-sm text-slate-700">{t('optionsEditor.required')}</span>
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" disabled={busy} onClick={() => moveGroup(group, -1)} aria-label={t('optionsEditor.moveUp')} className={iconButton}>
                      <ChevronUp className="w-4 h-4" />
                    </button>
                    <button type="button" disabled={busy} onClick={() => moveGroup(group, 1)} aria-label={t('optionsEditor.moveDown')} className={iconButton}>
                      <ChevronDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => deleteGroup(group)}
                      className="min-h-[44px] px-3 rounded-lg text-sm text-red-600 border border-red-200 hover:bg-red-50 flex items-center gap-1 disabled:opacity-40"
                    >
                      <Trash2 className="w-4 h-4" /> {t('optionsEditor.delete')}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => saveGroup(group)}
                      className="ml-auto min-h-[44px] px-4 rounded-lg text-sm font-medium bg-[#E3422C] text-white hover:bg-[#c93a24] flex items-center gap-1 disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" /> {t('optionsEditor.save')}
                    </button>
                  </div>

                  {/* Choices */}
                  <div className="bg-slate-50 rounded-lg p-2 space-y-2">
                    <p className="text-xs font-semibold text-slate-600">{t('optionsEditor.choices')}</p>
                    {group.options.map((option) => {
                      const od = optionDrafts[option.id];
                      if (!od) return null;
                      return (
                        <div key={option.id} className="grid grid-cols-2 sm:grid-cols-[1fr_1fr_110px_auto] gap-2 items-end bg-white border border-slate-200 rounded-lg p-2">
                          <div>
                            <label className="text-[11px] text-slate-500 block">{t('optionsEditor.optionLabel')}</label>
                            <input
                              value={od.label}
                              onChange={(e) => updateOptionDraft(option.id, { label: e.target.value })}
                              className="input-field w-full text-sm min-h-[44px]"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] text-slate-500 block">{t('optionsEditor.optionLabelHi')}</label>
                            <input
                              value={od.labelHi}
                              onChange={(e) => updateOptionDraft(option.id, { labelHi: e.target.value })}
                              placeholder={od.label}
                              lang="hi"
                              className="input-field w-full text-sm min-h-[44px]"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] text-slate-500 block">{t('optionsEditor.priceDelta')}</label>
                            <input
                              type="number"
                              value={od.priceDelta}
                              onChange={(e) => updateOptionDraft(option.id, { priceDelta: e.target.value })}
                              className="input-field w-full text-sm min-h-[44px]"
                            />
                          </div>
                          <label className="flex items-center gap-2 min-h-[44px] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={od.active}
                              onChange={(e) => updateOptionDraft(option.id, { active: e.target.checked })}
                              className="h-5 w-5"
                            />
                            <span className="text-sm text-slate-700">{t('optionsEditor.active')}</span>
                          </label>
                          <div className="col-span-2 sm:col-span-4 flex flex-wrap items-center gap-2">
                            <button type="button" disabled={busy} onClick={() => moveOption(group, option, -1)} aria-label={t('optionsEditor.moveUp')} className={iconButton}>
                              <ChevronUp className="w-4 h-4" />
                            </button>
                            <button type="button" disabled={busy} onClick={() => moveOption(group, option, 1)} aria-label={t('optionsEditor.moveDown')} className={iconButton}>
                              <ChevronDown className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => deleteOption(option)}
                              aria-label={t('optionsEditor.delete')}
                              className={`${iconButton} text-red-600 border-red-200`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => saveOption(option)}
                              className="ml-auto min-h-[44px] px-4 rounded-lg text-sm font-medium bg-[#E3422C] text-white hover:bg-[#c93a24] flex items-center gap-1 disabled:opacity-50"
                            >
                              <Save className="w-4 h-4" /> {t('optionsEditor.save')}
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    {/* New choice */}
                    <div className="grid grid-cols-2 sm:grid-cols-[1fr_1fr_110px_auto] gap-2 items-end">
                      <div>
                        <label className="text-[11px] text-slate-500 block">{t('optionsEditor.optionLabel')}</label>
                        <input
                          value={newDraft.label}
                          onChange={(e) => updateNewOptionDraft(group.id, { label: e.target.value })}
                          className="input-field w-full text-sm min-h-[44px]"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-500 block">{t('optionsEditor.optionLabelHi')}</label>
                        <input
                          value={newDraft.labelHi}
                          onChange={(e) => updateNewOptionDraft(group.id, { labelHi: e.target.value })}
                          placeholder={newDraft.label}
                          lang="hi"
                          className="input-field w-full text-sm min-h-[44px]"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-500 block">{t('optionsEditor.priceDelta')}</label>
                        <input
                          type="number"
                          value={newDraft.priceDelta}
                          onChange={(e) => updateNewOptionDraft(group.id, { priceDelta: e.target.value })}
                          className="input-field w-full text-sm min-h-[44px]"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => addOption(group)}
                        className="min-h-[44px] px-3 rounded-lg text-sm font-medium bg-[#fdece8] text-[#E3422C] border border-[#f3c9be] hover:bg-[#fbdcd4] flex items-center justify-center gap-1 disabled:opacity-50"
                      >
                        <Plus className="w-4 h-4" /> {t('optionsEditor.addOption')}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer: new step with its choices and extra prices */}
        <div className="p-4 border-t border-slate-200 space-y-3 max-h-[50vh] overflow-y-auto bg-[#fff5f0] rounded-b-2xl">
          <p className="text-sm font-bold text-black">{t('optionsEditor.newStep')}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="text-xs text-slate-500 mb-1 block">{t('optionsEditor.groupTitle')} *</label>
              <input
                value={newGroup.title}
                onChange={(e) => setNewGroup((g) => ({ ...g, title: e.target.value }))}
                placeholder={t('optionsEditor.groupTitlePlaceholder')}
                className="input-field w-full text-sm min-h-[44px]"
              />
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1 block">{t('optionsEditor.groupTitleHi')}</label>
              <input
                value={newGroup.titleHi}
                onChange={(e) => setNewGroup((g) => ({ ...g, titleHi: e.target.value }))}
                placeholder={newGroup.title}
                lang="hi"
                className="input-field w-full text-sm min-h-[44px]"
              />
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1 block">{t('optionsEditor.showAfter')}</label>
              <select
                value={newGroup.parentOptionId}
                onChange={(e) => setNewGroup((g) => ({ ...g, parentOptionId: e.target.value }))}
                className="input-field w-full text-sm min-h-[44px]"
              >
                <option value="">{t('optionsEditor.always')}</option>
                {groups.flatMap((g) =>
                  g.options.map((o) => (
                    <option key={o.id} value={o.id}>
                      {g.title} › {o.label}
                    </option>
                  ))
                )}
              </select>
            </div>
            <label className="flex items-center gap-2 min-h-[44px] sm:mt-5 cursor-pointer">
              <input
                type="checkbox"
                checked={newGroup.required}
                onChange={(e) => setNewGroup((g) => ({ ...g, required: e.target.checked }))}
                className="h-5 w-5"
              />
              <span className="text-sm text-slate-700">{t('optionsEditor.required')}</span>
            </label>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-600">{t('optionsEditor.choices')}</p>
            <p className="text-[11px] text-slate-500">{t('optionsEditor.priceHelp')}</p>
            {newGroupChoices.map((choice, index) => (
              <div key={index} className="grid grid-cols-2 sm:grid-cols-[1fr_1fr_110px_auto] gap-2 items-end">
                <div>
                  <label className="text-[11px] text-slate-500 block">{t('optionsEditor.optionLabel')}</label>
                  <input
                    value={choice.label}
                    onChange={(e) => updateNewGroupChoice(index, { label: e.target.value })}
                    className="input-field w-full text-sm min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 block">{t('optionsEditor.optionLabelHi')}</label>
                  <input
                    value={choice.labelHi}
                    onChange={(e) => updateNewGroupChoice(index, { labelHi: e.target.value })}
                    placeholder={choice.label}
                    lang="hi"
                    className="input-field w-full text-sm min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500 block">{t('optionsEditor.priceDelta')}</label>
                  <input
                    type="number"
                    value={choice.priceDelta}
                    onChange={(e) => updateNewGroupChoice(index, { priceDelta: e.target.value })}
                    className="input-field w-full text-sm min-h-[44px]"
                  />
                </div>
                <button
                  type="button"
                  disabled={newGroupChoices.length === 1}
                  onClick={() => setNewGroupChoices((prev) => prev.filter((_, i) => i !== index))}
                  aria-label={t('optionsEditor.delete')}
                  className={`${iconButton} text-red-600 border-red-200`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setNewGroupChoices((prev) => [...prev, { ...emptyOptionDraft }])}
              className="min-h-[44px] px-3 rounded-lg text-sm font-medium bg-white text-[#E3422C] border border-[#f3c9be] hover:bg-[#fdece8] flex items-center gap-1"
            >
              <Plus className="w-4 h-4" /> {t('optionsEditor.addChoiceRow')}
            </button>
          </div>

          <button
            type="button"
            disabled={busy || loading}
            onClick={addGroup}
            className="w-full min-h-[48px] px-4 rounded-lg text-sm font-semibold bg-[#E3422C] text-white hover:bg-[#c93a24] flex items-center justify-center gap-1 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" /> {t('optionsEditor.addGroup')}
          </button>
        </div>
      </div>
    </div>
  );
};