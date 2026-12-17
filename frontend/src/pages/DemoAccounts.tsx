import { ArrowRight, Calculator, Dumbbell, ShieldCheck, Users } from 'lucide-react';
import { Button } from '../shared/ui';
import { statuses, type Role } from '../shared/config';

export type DemoAccount = { role: Role; email: string; password: string };
const icons = { ADMIN: ShieldCheck, COACH: Dumbbell, ACCOUNTANT: Calculator, PARENT: Users };

export function DemoAccounts({ accounts, pending, onLogin }: {
  accounts: DemoAccount[];
  pending?: string;
  onLogin: (account: DemoAccount) => void;
}) {
  return (
    <div className="demo-accounts">
      {accounts.map((account) => {
        const {role, email, password} = account;
        const Icon = icons[role];
        return (
          <section key={role} className="demo-account">
            <div>
              <h3><Icon size={18} aria-hidden="true"/>{statuses[role]}</h3>
              <Button
                type="button"
                variant="ghost"
                aria-label={'Войти в демо, ' + statuses[role]}
                loading={pending === email}
                disabled={!!pending}
                onClick={() => onLogin(account)}
              >Войти <ArrowRight size={16}/></Button>
            </div>
            <dl>
              <dt>Логин</dt><dd>{email}</dd>
              <dt>Пароль</dt><dd>{password}</dd>
            </dl>
          </section>
        );
      })}
    </div>
  );
}