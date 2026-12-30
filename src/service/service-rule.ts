// 防御规则编辑器的数据结构模板（与后端 RuleInfo JSON 结构一致）
import i18n from '@/i18n';

const i18nGlobal = i18n.global as unknown as { t: (key: string, named?: Record<string, any>) => string };

export const RULE = {
  is_manual_rule: '1',
  rule_status: 1,
  rule_content: '',
  // 命中动作：deny(拦截,默认) / allow(放行) / log(仅记录)
  rule_action: 'deny',
  // allow 时可跳过的检测模块（["ALL"]=全部）
  rule_action_skips: [] as string[],
  rule_base: {
    salience: 10,
    // UI 仍保留输入/选择能力；新建时的默认占位按当前界面语言显示
    rule_name: i18nGlobal.t('fe.ui.rule.default_name'),
    rule_domain_code: i18nGlobal.t('fe.ui.rule.select_host'),
  },
  rule_condition: {
    relation_detail: [
      {
        fact_name: 'MF',
        attr: 'URL',
        attr_type: 'string',
        attr_judge: '==',
        attr_val: '/',
      },
    ],
    relation_symbol: '&&',
  },
  rule_do_assignment: [],
  rule_do_method: [],
};

export const RULE_RELATION_DETAIL = {
  fact_name: 'MF',
  attr: 'HOST',
  attr_type: '',
  attr_judge: '==',
  attr_val: '',
  attr_val2: 'True',
};

export const RULE_DO_ASSIGNMENT = {
  fact_name: '',
  attr: 'HOST',
  attr_type: 'string',
  attr_val: '',
};

export const RULE_DO_METHOD = {
  fact_name: '',
  method_name: '',
  parms: [],
};

export const RULE_DO_METHOD_PARM = {
  attr_type: 'string',
  attr_val: '',
};
