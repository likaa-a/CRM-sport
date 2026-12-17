import { fireEvent,render,screen,waitFor } from '@testing-library/react';
import { describe,it,expect,vi } from 'vitest';
import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import { DateInput,calendarValue } from './DateInput';
import { Form } from './ui';
describe('Русские календарные поля',()=>{
 it('показывает день первым и принимает выбор календаря',()=>{const change=vi.fn();render(<DateInput label="Дата" value="2026-12-01" onValueChange={change}/>);expect(screen.getByLabelText('Дата')).toHaveValue('01.12.2026');fireEvent.change(screen.getByLabelText('Выбрать дату в календаре'),{target:{value:'2026-12-17'}});expect(change).toHaveBeenCalledWith('2026-12-17')});
 it('принимает ввод с клавиатуры и отклоняет несуществующую дату',()=>{const change=vi.fn();render(<DateInput label="Дата" value="" onValueChange={change}/>);fireEvent.change(screen.getByLabelText('Дата'),{target:{value:'31.02.2026'}});expect(change).not.toHaveBeenCalled();expect(screen.getByRole('alert')).toBeVisible();fireEvent.change(screen.getByLabelText('Дата'),{target:{value:'28.02.2026'}});expect(change).toHaveBeenCalledWith('2026-02-28');expect(calendarValue('17.12.2026 25:00',true)).toBeNull()});
 it('форма отправляет ISO и не отправляет неверную дату',async()=>{const submit=vi.fn();render(<QueryClientProvider client={new QueryClient()}><Form fields={[{key:'birth_date',label:'Дата рождения',type:'date',required:true}]} onSubmit={submit}/></QueryClientProvider>);fireEvent.change(screen.getByLabelText('Дата рождения'),{target:{value:'31.02.2026'}});fireEvent.click(screen.getByRole('button',{name:'Сохранить'}));expect(await screen.findByText('Проверьте дату и время')).toBeVisible();expect(submit).not.toHaveBeenCalled();fireEvent.change(screen.getByLabelText('Дата рождения'),{target:{value:'11.02.2016'}});fireEvent.click(screen.getByRole('button',{name:'Сохранить'}));await waitFor(()=>expect(submit).toHaveBeenCalledWith({birth_date:'2016-02-11'}))});
});
